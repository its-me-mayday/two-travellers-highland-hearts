// Chapter 1, Edinburgh: the logic. Abilities (Luca's hack, Nicole's guide flag),
// attacks (camera flash, umbrella), the crowd at the frozen gate, midge swarms,
// frozen sheep, the livestock scale and the drawbridge, Ciuffo's commentary.

import * as THREE from "three";
import type RAPIER from "@dimforge/rapier3d-compat";
import type { HeroIndex, PadInput } from "../shared/protocol";
import type { Physics, Body } from "./physics";
import type { Fx } from "./render/fx";
import type { Hud, Speaker } from "./hud";
import type { Motion } from "./sim/movement";
import type { HeroView, Pose } from "./render/hero";
import { buildHero } from "./render/hero";
import { buildCiuffo, buildSheep, buildSwarm, setFrozen, type CowView, type SheepView, type SwarmView } from "./render/creatures";
import {
  buildBridge,
  buildGate,
  buildHackBox,
  buildHireCar,
  buildPostcard,
  buildScale,
  type BoxView,
  type BridgeView,
  type GateView,
  type PostcardView,
  type ScaleView,
} from "./render/props";
import { signTexture } from "./render/materials";
import { HIRE_CAR, MOAT, OBJECTIVES, POSTCARDS, SPOTS, STREET, ESPLANADE, PLAZA, type Stage, type Zone } from "./sim/edinburgh";
import { seeded } from "./sim/random";
import type { Shot } from "./cinema";
import type { Look } from "../shared/look";

/** A traveller, as the chapter sees it. The game owns movement and camera. */
export interface Actor {
  hero: HeroIndex;
  feet: THREE.Vector3;
  motion: Motion;
  view: HeroView;
  input: PadInput;
  pose: Pose;
  poseT: number;
  /** a timed pose (flash, swing, hurt, cheer) lasts until this runs out */
  poseLeft: number;
  hearts: number;
  invuln: number;
  /** button went down this frame */
  pressedAction: boolean;
  pressedAbility: boolean;
  cooldown: number;
}

export interface World {
  scene: THREE.Scene;
  physics: Physics;
  fx: Fx;
  hud: Hud;
  actors: Actor[];
  buzz(hero: HeroIndex, ms: number): void;
  /** text in the phone's status bar */
  phoneHint(hero: HeroIndex, text: string): void;
  setCheckpoint(at: THREE.Vector3): void;
  /** knock a traveller back and take a heart */
  hurt(a: Actor, from: THREE.Vector3): void;
  /** play a cutscene (after any that is playing) */
  cinematic(shots: Shot[], onDone?: () => void): void;
  inCinema(): boolean;
}

export const MAX_HEARTS = 3;

const HACK_RANGE = 1.7;
const HACK_TIME = 1.5;
const FLAG_RANGE = 10;
const FLASH = { range: 5, cos: 0.45, cooldown: 0.55, pose: 0.4 };
const SWING = { range: 2.6, cos: -0.1, cooldown: 0.45, pose: 0.36 };

type Line = { who: Speaker; text: string };

/**
 * Help comes only if you're stuck: after this many seconds in a stage,
 * Ciuffo chimes in, vaguely first, plainly at the end.
 */
const HINTS: Partial<Record<Stage, [number, string][]>> = {
  gate: [
    [45, "Quella cassetta grigia sul marciapiede… sembra fatta apposta per un telefono un po' troppo furbo."],
    [90, "E quei turisti? Se passasse una guida con la bandierina, la seguirebbero ovunque."],
    [150, "Nicole, tieni premuto Abilità e portali via. Luca, tieni premuto Abilità vicino alla centralina."],
  ],
  midges: [
    [30, "Contro i moscerini serve un colpo deciso. O un bel lampo di luce."],
    [70, "Azione! Il flash di Luca, l'ombrello di Nicole."],
  ],
  sheep: [
    [40, "Non sono cattive, sono solo gelide dentro. Un colpetto affettuoso e si sciolgono."],
    [80, "Colpitele un paio di volte con Azione."],
  ],
  scale: [
    [45, "Quella vecchia pesa… chissà cosa succede se ci sale sopra qualcuno di lanoso."],
    [90, "Le pecore calme seguono chiunque abbia una bandierina. E la lancetta arriva fino a tre."],
    [150, "Nicole, porta tre pecore sulla pesa con la bandierina."],
  ],
  bridge: [[25, "L'argano ora è libero dal ghiaccio. Luca, il tuo telefono non ha niente da dire?"]],
};

const LINES: Record<string, Line[]> = {
  intro: [
    { who: "Ciuffo", text: "Ah, finalmente una coppia ancora calda! Benvenuti a Edimburgo, piccioncini." },
    { who: "Ciuffo", text: "Sono Ciuffo: mucca delle Highlands, consulente di coppia, bellissimo." },
    { who: "Ciuffo", text: "Il castello è lassù, in cima al Royal Mile. E tenetevi per mano. Metaforicamente." },
  ],
  gate: [
    { who: "Nicole", text: "Il cancello è congelato!" },
    { who: "Luca", text: "E quella folla non si sposta di un millimetro. Tutti in posa per lo stesso selfie." },
  ],
  gateOpen: [
    { who: "Nicole", text: "Il tuo telefono e la mia bandierina. Squadra." },
  ],
  midges: [
    { who: "Ciuffo", text: "Midges! I veri padroni della Scozia. Difendetevi!" },
  ],
  midgesDone: [{ who: "Nicole", text: "Spariti! Finalmente respiro. E i miei capelli ringraziano." }],
  sheep: [
    { who: "Luca", text: "Pecore. Congelate. E arrabbiate." },
    { who: "Nicole", text: "Povere. Hanno freddo dentro." },
  ],
  sheepDone: [{ who: "Nicole", text: "Guarda come sono tenere adesso! Me le porto tutte a casa." }],
  scale: [
    { who: "Luca", text: "Il ponte levatoio è alzato. E l'argano è sotto un blocco di ghiaccio." },
    { who: "Nicole", text: "Una pesa per il bestiame, qui? Strano posto." },
  ],
  scaleDone: [{ who: "Nicole", text: "Tre pecore, zero proteste. Vai, amore!" }],
  bridge: [{ who: "Luca", text: "Ponte giù. Dopo di te." }],
  finish: [
    { who: "Cailleach", text: "Due cuori caldi nella MIA città? Che schifo. Ci vediamo a Pitlochry, colombelle." },
    { who: "Ciuffo", text: "Uh, permalosa. Andiamo, le Highlands vi aspettano." },
    { who: "Ciuffo", text: "E ricordatevi: a Kilchoan il distributore è chiuso. Il pieno fatelo a Mallaig." },
  ],
  ciuffoMap: [
    { who: "Ciuffo", text: "Ho sentito che avete una mappa del viaggio con sette livelli. Sette! Io ne ho uno solo: erba." },
    { who: "Nicole", text: "Quella è opera sua. Ingegneri." },
    { who: "Luca", text: "Dettagli da ingegnere. Il distributore chiuso l'abbiamo segnato, però." },
  ],
  car: [
    { who: "Nicole", text: "La nostra macchina a noleggio! Targa NON IMPAZZIRE." },
    { who: "Luca", text: "Guida a sinistra e rotonde al contrario: il nome era d'obbligo." },
  ],
  allPostcards: [{ who: "Ciuffo", text: "Tutte le cartoline! Il viaggio intero, da Edimburgo a Edimburgo. Mi commuovo. È il fieno." }],
  lockedBox: [{ who: "Luca", text: "È ghiacciata. Qualcosa la tiene bloccata." }],
};

// ------------------------------------------------------------------ entities

interface HackBox {
  view: BoxView;
  pos: THREE.Vector3;
  progress: number;
  done: boolean;
  locked: boolean;
  onDone(): void;
}

interface Walker {
  body: Body;
  feet: THREE.Vector3;
  vel: THREE.Vector3;
  facing: number;
  /** following Nicole's flag */
  following: boolean;
  slot: number;
  /** seconds spent pushing against something */
  stuck: number;
  /** keep following for a moment if the flag drops (a hit, a cheer) */
  grace: number;
}

interface Tourist extends Walker {
  view: HeroView;
  home: THREE.Vector3;
}

interface Sheep extends Walker {
  view: SheepView;
  mood: "frozen" | "charge" | "calm";
  hp: number;
  timer: number;
  wander: THREE.Vector3;
  chargeDir: THREE.Vector3;
}

interface Swarm {
  view: SwarmView;
  pos: THREE.Vector3;
  home: THREE.Vector3;
  hp: number;
  active: boolean;
  dead: boolean;
  retreat: number;
  stun: number;
}

interface Statue {
  view: HeroView;
  zone: Zone;
  thawed: boolean;
  t: number;
  at: THREE.Vector3;
}

const LOOKS: Look[] = [
  { hair: "curly", hairColor: "#2b1d16", skin: "#c58c63", glasses: "round", beard: "none", suit: "#e8b44a", legs: "#30384a", pack: "#3f6b45" },
  { hair: "bun", hairColor: "#d9b27a", skin: "#f6c9a4", glasses: "sun", beard: "none", suit: "#4fa3a5", legs: "#4a3a2a", pack: "#7a2430" },
  { hair: "buzz", hairColor: "#1d1a18", skin: "#8d5a3b", glasses: "none", beard: "full", suit: "#c8553d", legs: "#2a2638", pack: "#2f4a6b" },
  { hair: "ponytail", hairColor: "#9a4a22", skin: "#f3d2b5", glasses: "square", beard: "none", suit: "#7c5aa6", legs: "#2a2638", pack: "#e8b44a" },
  { hair: "quiff", hairColor: "#6b5a4a", skin: "#e8b896", glasses: "none", beard: "stubble", suit: "#2f7a4a", legs: "#3a3550", pack: "#b8462e" },
];

const flat = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
const yawTo = (from: THREE.Vector3, to: THREE.Vector3) => Math.atan2(-(to.z - from.z), to.x - from.x);
const forward = (yaw: number) => new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));

export class Chapter1 {
  stage: Stage = "intro";
  finished = false;

  private lines: Line[] = [];
  private lineT = 0;
  private said = new Set<string>();
  private time = 0;

  private ciuffo: CowView;
  private ciuffoPos = new THREE.Vector3(...SPOTS.ciuffo);
  private gate: GateView;
  private gateCollider: RAPIER.Collider | null;
  private gateOpen = 0;
  private gateBox: HackBox;
  private winchBox: HackBox;
  private boxes: HackBox[];
  private tourists: Tourist[] = [];
  private sheep: Sheep[] = [];
  private swarms: Swarm[] = [];
  private statues: Statue[] = [];
  private scale: ScaleView;
  private onScale = 0;
  private scaleFull = false;
  private bridge: BridgeView;
  private bridgeDown = 0;
  private bridgeLowering = false;
  private checkpoint = 0;
  private thawProgress = 0;
  /** seconds in the current stage, and how many hints were given */
  private stageT = 0;
  private wasInCinema = false;
  private hintsGiven = 0;
  private postcards: { view: PostcardView; at: THREE.Vector3; title: string; text: string; found: boolean }[] = [];
  private postcardsFound = 0;

  constructor(private w: World) {
    const scene = w.scene;

    this.ciuffo = buildCiuffo();
    this.ciuffo.root.position.copy(this.ciuffoPos);
    this.ciuffo.root.rotation.y = Math.PI * 0.75; // facing the start, towards the travellers
    scene.add(this.ciuffo.root);

    // the frozen gate across the street, with its collider
    this.gate = buildGate(STREET.facade * 2 - 0.7);
    this.gate.root.position.set(0, 0, SPOTS.gate.z);
    this.gate.setOpen(0);
    scene.add(this.gate.root);
    this.gateCollider = w.physics.addDynamicBlock({ p: [0, 2, SPOTS.gate.z], s: [STREET.facade * 2, 4, 0.4], m: "invisible" });

    const mkBox = (at: readonly [number, number, number], yaw: number, locked: boolean, onDone: () => void): HackBox => {
      const view = buildHackBox();
      view.root.position.set(...at);
      view.root.rotation.y = yaw;
      scene.add(view.root);
      w.physics.addDynamicBlock({ p: [at[0], 0.65, at[2]], s: [0.6, 1.3, 0.9], m: "invisible" });
      return { view, pos: new THREE.Vector3(...at), progress: 0, done: false, locked, onDone };
    };
    // screens face the street
    this.gateBox = mkBox(SPOTS.gateBox, 0, false, () => this.openGate());
    this.winchBox = mkBox(SPOTS.winchBox, 0, true, () => this.lowerBridge());
    this.boxes = [this.gateBox, this.winchBox];

    // tourists queueing for a selfie in front of the gate box
    const r = seeded(4);
    SPOTS.crowd.forEach(([x, z], i) => {
      const view = buildHero(LOOKS[i % LOOKS.length]);
      scene.add(view.root);
      const feet = new THREE.Vector3(x, 0, z);
      const body = w.physics.addTraveller([x, 0, z], { half: 0.4, radius: 0.36 });
      this.tourists.push({ view, body, feet, vel: new THREE.Vector3(), facing: r() * 6, following: false, slot: i, stuck: 0, grace: 0, home: feet.clone() });
    });

    SPOTS.sheep.forEach(([x, z], i) => {
      const view = buildSheep();
      scene.add(view.root);
      const feet = new THREE.Vector3(x, 0, z);
      const body = w.physics.addTraveller([x, 0, z], { half: 0.2, radius: 0.38 });
      this.sheep.push({
        view,
        body,
        feet,
        vel: new THREE.Vector3(),
        facing: r() * 6,
        following: false,
        slot: i,
        stuck: 0,
        grace: 0,
        mood: "frozen",
        hp: 2,
        timer: r() * 2,
        wander: feet.clone(),
        chargeDir: new THREE.Vector3(),
      });
    });

    for (const p of SPOTS.swarms) {
      const view = buildSwarm();
      const pos = new THREE.Vector3(...p);
      view.root.position.copy(pos);
      scene.add(view.root);
      this.swarms.push({ view, pos, home: pos.clone(), hp: 3, active: false, dead: false, retreat: 0, stun: 0 });
    }

    for (const s of SPOTS.statues) {
      const view = buildHero(LOOKS[Math.floor(r() * LOOKS.length)]);
      const at = new THREE.Vector3(s.p[0], 0.12, s.p[1]);
      view.root.position.copy(at);
      view.root.rotation.y = r() * Math.PI * 2;
      setFrozen(view.root, true);
      scene.add(view.root);
      this.statues.push({ view, zone: s.zone, thawed: false, t: 0, at });
      // frozen mid-step, mid-wave, mid-selfie
      view.animate(0.016, { speed: 0.6, grounded: true, vy: 0, turn: 0, pose: r() < 0.4 ? "cheer" : "none", poseT: 0.3, idleT: 0, hurtFlash: false });
    }

    this.scale = buildScale(SPOTS.plate.r, signTexture("Pesa del bestiame", "#3a2a1a"));
    this.scale.root.position.set(SPOTS.plate.x, 0, SPOTS.plate.z);
    scene.add(this.scale.root);

    this.bridge = buildBridge(MOAT.bridgeHalf * 2, MOAT.z0 - MOAT.z1 + 0.4);
    this.bridge.root.position.set(0, 0, MOAT.z1);
    this.bridge.setDown(0);
    scene.add(this.bridge.root);

    // easter eggs: the road trip's postcards and its hire car
    for (const pc of POSTCARDS) {
      const view = buildPostcard(pc.title);
      const at = new THREE.Vector3(pc.at[0], 1.0, pc.at[1]);
      view.root.position.copy(at);
      scene.add(view.root);
      this.postcards.push({ view, at, title: pc.title, text: pc.text, found: false });
    }
    const car = buildHireCar();
    car.position.set(HIRE_CAR.x, 0, HIRE_CAR.z);
    car.rotation.y = HIRE_CAR.yaw;
    scene.add(car);

  }

  /** After the opening film: Ciuffo says hello and the first objective appears. */
  begin() {
    this.w.hud.showLocation("Edimburgo", "Royal Mile");
    this.queue("intro");
    this.w.hud.setObjective(OBJECTIVES.intro);
    for (const a of this.w.actors) this.w.phoneHint(a.hero, OBJECTIVES.intro);
  }

  /** The opening film: the city, the Cailleach's frost, and the two of them. */
  introShots(): Shot[] {
    return [
      {
        from: [[130, 42, 45], [20, 10, -40]],
        to: [[95, 30, 12], [0, 6, -60]],
        dur: 7,
        say: { who: "Ciuffo", text: "Scozia. Una città di pietra, vento e cornamuse, sotto un vecchio vulcano." },
      },
      {
        from: [[0, 17, 4], [0, 6, -40]],
        to: [[0, 11, -38], [0, 4, -92]],
        dur: 7.5,
        say: { who: "Ciuffo", text: "Edimburgo: il castello lassù, il Royal Mile quaggiù, e in mezzo festoni, whisky e turisti." },
      },
      {
        from: [[0, 5, -76], [0, 15, -135]],
        to: [[0, 9, -92], [0, 22, -145]],
        dur: 6,
        say: { who: "Ciuffo", text: "Poi una notte scese dalle Highlands la Cailleach, la strega dell'inverno. E lei l'amore non lo sopporta." },
      },
      {
        from: [[-1.5, 2.4, -27], [-5, 1.2, -33]],
        to: [[2.5, 2.1, -36], [-5, 1, -34]],
        dur: 5.5,
        say: { who: "Ciuffo", text: "Con un soffio gelato congelò la città. E ogni cuore di Scozia." },
      },
      {
        from: [[-1, 3.2, -11], [0, 2, -22]],
        to: [[1.8, 2.6, -15.5], [5, 1.2, -19]],
        dur: 5,
        say: { who: "Ciuffo", text: "Cancelli di ghiaccio, pecore scorbutiche, turisti immobili in posa per un selfie…" },
      },
      {
        from: [[7, 3, 9], [0, 1, 14]],
        to: [[-7, 2.4, 9], [0, 1, 14]],
        dur: 6,
        say: { who: "Ciuffo", text: "Tutti. Tranne due." },
      },
      {
        from: [[0, 1.9, 9.2], [0, 1.2, 14]],
        to: [[0, 1.6, 10.6], [0, 1.2, 14]],
        dur: 5,
        card: { kicker: "Capitolo 1", title: "Edimburgo", sub: "Two Travellers · Highland Hearts" },
      },
    ];
  }

  /** Is Ciuffo (or anyone) talking: the game uses it to slow nothing, just for animation. */
  get speaker(): Speaker | null {
    return this.lines[0]?.who ?? null;
  }

  /** How much of the Cailleach's frost is left (drives the snow). */
  get frost(): number {
    return 1 - this.thawProgress;
  }

  debugState() {
    return {
      stage: this.stage,
      finished: this.finished,
      gateBox: this.gateBox.progress,
      gateDone: this.gateBox.done,
      tourists: this.tourists.map((t) => [+t.feet.x.toFixed(2), +t.feet.z.toFixed(2), t.following]),
      swarms: this.swarms.map((s) => [s.hp, s.active, s.dead]),
      sheep: this.sheep.map((s) => [s.mood, s.hp, +s.feet.x.toFixed(1), +s.feet.z.toFixed(1), s.following]),
      onScale: this.onScale,
      winch: [this.winchBox.locked, this.winchBox.progress, this.winchBox.done],
      bridge: this.bridgeDown,
      hearts: this.w.actors.map((a) => a.hearts),
      postcards: this.postcardsFound,
    };
  }

  // ------------------------------------------------------------ dialogue

  private queue(key: string) {
    if (this.said.has(key)) return;
    this.said.add(key);
    const wasEmpty = this.lines.length === 0;
    this.lines.push(...LINES[key]);
    if (wasEmpty && !this.w.inCinema()) this.showLine();
  }

  private showLine() {
    const l = this.lines[0];
    this.w.hud.say(l ? l.who : null, l ? l.text : "");
    this.lineT = l ? 1.6 + l.text.length * 0.045 : 0;
  }

  // ------------------------------------------------------------ events

  private setStage(s: Stage) {
    if (this.stage === s) return;
    this.stage = s;
    this.stageT = 0;
    this.hintsGiven = 0;
    this.w.hud.setObjective(OBJECTIVES[s]);
    for (const a of this.w.actors) this.w.phoneHint(a.hero, OBJECTIVES[s]);
  }

  private cheer() {
    for (const a of this.w.actors) {
      a.pose = "cheer";
      a.poseT = 0;
      a.poseLeft = 1.4;
      this.w.fx.hearts3(a.feet.clone().add(new THREE.Vector3(0, 1.6, 0)), 5);
      this.w.buzz(a.hero, 60);
    }
  }

  private thaw(zone: Zone) {
    for (const s of this.statues) {
      if (s.zone !== zone || s.thawed) continue;
      s.thawed = true;
      setFrozen(s.view.root, false);
      this.w.fx.ice(s.at.clone().add(new THREE.Vector3(0, 1, 0)), 20);
      this.w.fx.hearts3(s.at.clone().add(new THREE.Vector3(0, 1.8, 0)), 4);
    }
    this.thawProgress = Math.min(1, this.thawProgress + 0.25);
  }

  private openGate() {
    this.w.cinematic([
      {
        from: [[-2.5, 2.6, -12.5], [0, 2, -22]],
        to: [[1.5, 4.2, -14], [0, 1.4, -23]],
        dur: 3.6,
        say: { who: "Luca", text: "Accesso consentito. Il ghiaccio non regge il mio codice." },
      },
    ]);
    this.w.fx.ice(new THREE.Vector3(0, 2.5, SPOTS.gate.z), 60);
    if (this.gateCollider) this.w.physics.removeCollider(this.gateCollider);
    this.gateCollider = null;
    this.thaw("gate");
    this.cheer();
    this.queue("gateOpen");
    this.setStage("midges");
    for (const t of this.tourists) t.following = false;
  }

  private lowerBridge() {
    this.w.cinematic([
      {
        from: [[-10, 4.5, -108], [0, 2, -116]],
        to: [[-7, 6, -104], [0, 0, -116]],
        dur: 3.8,
        say: { who: "Luca", text: "Argano sbloccato. Ponte in discesa." },
      },
    ]);
    this.bridgeLowering = true;
    this.w.fx.sparkle(this.winchBox.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), "#3fd47a", 16);
    this.cheer();
  }

  // ------------------------------------------------------------ per fixed step (moves NPC bodies)

  fixed(dt: number) {
    const nicole = this.w.actors[1];
    const flagUp = nicole.pose === "flag";

    // followers: tourists and calm sheep go after Nicole's flag
    let slot = 0;
    const followers: Walker[] = [];
    const follow = (w: Walker) => {
      if (flagUp) {
        w.following ||= flat(w.feet, nicole.feet) < FLAG_RANGE;
        w.grace = 1.5;
      } else if (w.following && nicole.poseLeft > 0) {
        // she only lowered the flag because something happened: wait a moment
        w.grace -= dt;
        w.following = w.grace > 0;
      } else w.following = false;
      if (w.following) followers.push(w);
    };
    this.tourists.forEach(follow);
    for (const s of this.sheep) if (s.mood === "calm") follow(s);
    for (const f of followers) f.slot = slot++;

    for (const t of this.tourists) {
      this.walk(t, t.following ? this.followSpot(nicole, t) : null, 5.2, dt);
    }

    for (const s of this.sheep) this.sheepStep(s, dt, nicole);
  }

  private followSpot(n: Actor, w: Walker): THREE.Vector3 {
    // Stuck on a corner: head straight for the guide, she knows the way.
    if (w.stuck > 0.25) {
      if (w.stuck > 1.2) w.stuck = 0;
      return n.feet.clone();
    }
    // a loose fan behind the guide, bunching up when she stops
    const moving = Math.hypot(n.motion.vx, n.motion.vz) > 1;
    const back = forward(n.motion.facing).multiplyScalar(-1);
    const side = new THREE.Vector3(-back.z, 0, back.x);
    const row = Math.floor(w.slot / 3);
    const col = (w.slot % 3) - 1;
    return n.feet
      .clone()
      .addScaledVector(back, (moving ? 1.6 : 0.9) + row * (moving ? 1.2 : 0.8))
      .addScaledVector(side, col * (moving ? 1.1 : 0.85));
  }

  private walk(w: Walker, target: THREE.Vector3 | null, speed: number, dt: number) {
    const want = new THREE.Vector3();
    if (target) {
      want.set(target.x - w.feet.x, 0, target.z - w.feet.z);
      const d = want.length();
      if (d > 0.4) want.multiplyScalar(Math.min(speed, d * 3) / d);
      else want.set(0, 0, 0);
    }
    w.vel.lerp(want, Math.min(1, dt * 8));
    if (w.vel.lengthSq() > 0.04) {
      const yaw = Math.atan2(-w.vel.z, w.vel.x);
      let d = yaw - w.facing;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      w.facing += d * Math.min(1, dt * 10);
    }
    // Standing still, don't touch the physics at all: the character controller would
    // otherwise step aside whenever someone leans on it, and the crowd would leak.
    if (w.vel.lengthSq() < 0.01 && !target) {
      w.vel.set(0, 0, 0);
      return;
    }
    const res = this.w.physics.move(w.body, { x: w.vel.x * dt, y: -3 * dt, z: w.vel.z * dt });
    const moved = Math.hypot(res.moved.x, res.moved.z);
    w.stuck = moved < Math.hypot(w.vel.x, w.vel.z) * dt * 0.3 ? w.stuck + dt : 0;
    w.feet.copy(res.feet);
  }

  private sheepStep(s: Sheep, dt: number, nicole: Actor) {
    s.timer -= dt;
    const near = this.nearest(s.feet);
    if (s.mood === "calm") {
      if (s.following) return this.walk(s, this.followSpot(nicole, s), 5.4, dt);
      // a calm sheep left on the scale stays there, happily
      const onScale = Math.hypot(s.feet.x - SPOTS.plate.x, s.feet.z - SPOTS.plate.z) < SPOTS.plate.r - 0.3;
      if (onScale) return this.walk(s, null, 0, dt);
      if (s.timer <= 0) {
        s.timer = 2 + Math.random() * 3;
        s.wander.set(s.feet.x + (Math.random() - 0.5) * 3, 0, s.feet.z + (Math.random() - 0.5) * 3);
      }
      return this.walk(s, s.wander, 0.9, dt);
    }
    if (s.mood === "charge") {
      s.vel.copy(s.chargeDir).multiplyScalar(7.5);
      const res = this.w.physics.move(s.body, { x: s.vel.x * dt, y: -3 * dt, z: s.vel.z * dt });
      const blocked = Math.hypot(res.moved.x, res.moved.z) < 7.5 * dt * 0.3;
      s.feet.copy(res.feet);
      s.facing = Math.atan2(-s.chargeDir.z, s.chargeDir.x);
      if (near && near.d < 1.0 && near.a.invuln <= 0) this.w.hurt(near.a, s.feet);
      if (s.timer <= 0 || blocked) {
        s.mood = "frozen";
        s.timer = 1.6 + Math.random();
        s.vel.set(0, 0, 0);
      }
      return;
    }
    // frozen and grumpy: wander, charge anyone who gets close
    if (near && near.d < 6.5 && s.timer <= 0) {
      s.mood = "charge";
      s.timer = 0.9;
      s.chargeDir.set(near.a.feet.x - s.feet.x, 0, near.a.feet.z - s.feet.z).normalize();
      this.w.fx.dust(s.feet.clone(), 6);
      return;
    }
    if (s.timer <= -2) {
      s.timer = 0;
      s.wander.set(-8 + (Math.random() - 0.5) * 8, 0, -57 + (Math.random() - 0.5) * 10);
    }
    // face whoever is close, otherwise amble
    this.walk(s, near && near.d < 6.5 ? null : s.wander, 1.2, dt);
    if (near && near.d < 6.5) s.facing = yawTo(s.feet, near.a.feet);
  }

  private nearest(p: THREE.Vector3): { a: Actor; d: number } | null {
    let best: { a: Actor; d: number } | null = null;
    for (const a of this.w.actors) {
      const d = flat(a.feet, p);
      if (!best || d < best.d) best = { a, d };
    }
    return best;
  }

  // ------------------------------------------------------------ per frame

  frame(dt: number) {
    this.time += dt;
    const t = this.time;
    const w = this.w;

    // dialogue (the cutscenes speak for themselves)
    if (this.lines.length && !w.inCinema()) {
      if (this.wasInCinema) this.showLine(); // pick the conversation back up after a cutscene
      this.lineT -= dt;
      if (this.lineT <= 0) {
        this.lines.shift();
        this.showLine();
      }
    }
    this.ciuffo.animate(t, this.speaker === "Ciuffo");
    // Ciuffo turns to whoever is nearest
    const nh = this.nearest(this.ciuffoPos);
    if (nh && nh.d < 12) {
      const want = yawTo(this.ciuffoPos, nh.a.feet);
      let d = want - this.ciuffo.root.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.ciuffo.root.rotation.y += d * Math.min(1, dt * 2);
    }

    // abilities and attacks
    for (const a of w.actors) this.actorFrame(a, dt);

    // boxes
    for (const b of this.boxes) b.view.set(b.progress, b.done, b.locked, t);

    // gate swings open
    if (this.gateBox.done && this.gateOpen < 1) {
      this.gateOpen = Math.min(1, this.gateOpen + dt * 0.8);
      this.gate.setOpen(1 - Math.pow(1 - this.gateOpen, 3));
    }

    // tourists animate
    for (const tr of this.tourists) {
      tr.view.root.position.copy(tr.feet);
      tr.view.root.rotation.y = tr.following || tr.vel.lengthSq() > 0.05 ? tr.facing : yawTo(tr.feet, this.gateBox.pos) + Math.PI;
      const speed = Math.min(1, tr.vel.length() / 5);
      tr.view.animate(dt, { speed, grounded: true, vy: 0, turn: 0, pose: this.gateBox.done && speed < 0.1 ? "cheer" : "none", poseT: t % 1.4, idleT: speed < 0.05 ? t : 0, hurtFlash: false });
    }

    // sheep animate
    for (const s of this.sheep) {
      s.view.root.position.copy(s.feet);
      s.view.root.rotation.y = s.facing;
      s.view.animate(dt, Math.min(1.5, s.vel.length() / 4), s.mood, t);
    }

    // midges
    for (const sw of this.swarms) this.swarmFrame(sw, dt, t);

    // statues that were thawed wave and dance a bit
    for (const s of this.statues) {
      if (!s.thawed) continue;
      s.t += dt;
      s.view.animate(dt, { speed: 0, grounded: true, vy: 0, turn: 0, pose: s.t < 3 ? "cheer" : "none", poseT: s.t, idleT: s.t, hurtFlash: false });
    }

    // scale: count calm sheep standing on it
    this.onScale = this.sheep.filter((s) => s.mood === "calm" && Math.hypot(s.feet.x - SPOTS.plate.x, s.feet.z - SPOTS.plate.z) < SPOTS.plate.r).length;
    this.scale.set(this.onScale, SPOTS.plate.need, t);
    const full = this.onScale >= SPOTS.plate.need;
    if (full && !this.scaleFull) {
      this.scaleFull = true;
      this.winchBox.locked = false;
      w.cinematic([
        {
          from: [[3, 3.2, -103], [8.6, 1, -108]],
          to: [[4.5, 2.4, -105], [8.6, 0.9, -108]],
          dur: 2.8,
          say: { who: "Nicole", text: "La lancetta è arrivata a tre! Guarda l'argano!" },
        },
      ]);
      w.fx.ice(this.winchBox.pos.clone().add(new THREE.Vector3(0, 1, 0)), 30);
      w.fx.hearts3(new THREE.Vector3(SPOTS.plate.x, 1.5, SPOTS.plate.z), 8);
      this.queue("scaleDone");
      if (!this.winchBox.done) this.setStage("bridge");
    }

    // bridge
    if (this.bridgeLowering && this.bridgeDown < 1) {
      this.bridgeDown = Math.min(1, this.bridgeDown + dt * 0.35);
      this.bridge.setDown(1 - Math.pow(1 - this.bridgeDown, 2));
      if (this.bridgeDown >= 1) {
        w.physics.addDynamicBlock({
          p: [0, -0.15, (MOAT.z0 + MOAT.z1) / 2],
          s: [MOAT.bridgeHalf * 2, 0.3, MOAT.z0 - MOAT.z1 + 0.6],
          m: "invisible",
        });
        w.fx.dust(new THREE.Vector3(0, 0.2, MOAT.z0 - 0.5), 14);
        this.queue("bridge");
        this.thaw("castle");
        this.setStage("done");
      }
    }

    this.wasInCinema = w.inCinema();
    this.easterEggs(t);
    this.storyTriggers();
    this.checkpoints();
    this.hints(dt);
  }

  private actorFrame(a: Actor, dt: number) {
    const w = this.w;
    a.cooldown = Math.max(0, a.cooldown - dt);
    const luca = a.hero === 0;

    // attack on press
    if (a.pressedAction && a.cooldown <= 0 && a.poseLeft <= 0) {
      const spec = luca ? FLASH : SWING;
      a.pose = luca ? "flash" : "umbrella";
      a.poseT = 0;
      a.poseLeft = spec.pose;
      a.cooldown = spec.cooldown;
      this.attack(a, spec);
    }

    // ability while held (only when no timed pose is running)
    if (a.poseLeft <= 0) {
      const held = a.input.ability;
      const want: Pose = held ? (luca ? "hack" : "flag") : "none";
      if (a.pose !== want) {
        a.pose = want;
        a.poseT = 0;
      }
    }

    if (luca) {
      for (const b of this.boxes) {
        const near = flat(a.feet, b.pos) < HACK_RANGE;
        if (a.pose === "hack" && near && !b.done && !b.locked) {
          b.progress = Math.min(1, b.progress + dt / HACK_TIME);
          if (Math.random() < dt * 10) w.fx.sparkle(b.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), "#7fe0ff", 2);
          if (b.progress >= 1) {
            b.done = true;
            w.buzz(0, 120);
            b.onDone();
          }
        } else if (!b.done) {
          b.progress = Math.max(0, b.progress - dt * 0.6);
        }
        if (a.pose === "hack" && near && b.locked) this.queue("lockedBox");
      }
    }
    if (!luca && a.pose === "flag" && Math.random() < dt * 6) {
      w.fx.sparkle(a.view.propPoint(new THREE.Vector3()), "#ff9ab8", 1);
    }
  }

  private attack(a: Actor, spec: { range: number; cos: number }) {
    const w = this.w;
    const fwd = forward(a.motion.facing);
    const origin = a.feet.clone().add(new THREE.Vector3(0, 1.1, 0));
    if (a.hero === 0) w.fx.flash(origin.clone().addScaledVector(fwd, 0.6), w.scene);
    else w.fx.dust(a.feet.clone().addScaledVector(fwd, 0.8), 4);
    w.buzz(a.hero, 25);

    const inFront = (p: THREE.Vector3) => {
      const d = new THREE.Vector3(p.x - a.feet.x, 0, p.z - a.feet.z);
      const len = d.length();
      return len < spec.range && (len < 0.6 || d.divideScalar(len).dot(fwd) > spec.cos);
    };

    for (const sw of this.swarms) {
      if (!sw.active || sw.dead || !inFront(sw.pos)) continue;
      sw.hp -= 1;
      sw.stun = 0.8;
      sw.retreat = 0.6;
      w.fx.sparkle(sw.pos, "#ffffff", 10);
      if (sw.hp <= 0) {
        sw.dead = true;
        w.fx.sparkle(sw.pos, "#ffe28a", 24);
        w.fx.hearts3(sw.pos, 3);
      }
    }
    for (const s of this.sheep) {
      if (s.mood === "calm" || !inFront(s.feet)) continue;
      s.hp -= 1;
      s.mood = "frozen";
      s.timer = 1.2;
      s.vel.set(0, 0, 0);
      // a little knock back
      const away = new THREE.Vector3(s.feet.x - a.feet.x, 0, s.feet.z - a.feet.z).normalize().multiplyScalar(0.6);
      const res = this.w.physics.move(s.body, { x: away.x, y: 0, z: away.z });
      s.feet.copy(res.feet);
      w.fx.ice(s.feet.clone().add(new THREE.Vector3(0, 0.8, 0)), 10);
      if (s.hp <= 0) {
        s.mood = "calm";
        s.timer = 1;
        w.fx.hearts3(s.feet.clone().add(new THREE.Vector3(0, 1.2, 0)), 6);
      }
    }
  }

  private swarmFrame(sw: Swarm, dt: number, t: number) {
    const strength = sw.dead ? Math.max(0, (sw.view.root.userData.fade ?? 1) - dt * 1.5) : 0.4 + 0.2 * sw.hp;
    if (sw.dead) sw.view.root.userData.fade = strength;
    sw.view.animate(t, strength, sw.active && !sw.dead);
    sw.view.root.visible = strength > 0.01;
    if (!sw.active || sw.dead) {
      sw.view.root.position.copy(sw.pos);
      return;
    }
    sw.stun = Math.max(0, sw.stun - dt);
    sw.retreat = Math.max(0, sw.retreat - dt);
    const near = this.nearest(sw.pos);
    if (!near) return;
    const target = near.a.feet.clone().add(new THREE.Vector3(Math.sin(t * 1.7) * 0.4, 1.3, Math.cos(t * 1.3) * 0.4));
    const dir = target.clone().sub(sw.pos);
    const dist = dir.length();
    // don't chase too far from home: they're territorial little beasts
    const leash = flat(sw.pos, sw.home) > 16;
    let speed = sw.stun > 0 ? 0 : 2.3;
    if (sw.retreat > 0) speed = -3.5;
    if (leash && sw.retreat <= 0) {
      dir.copy(sw.home).sub(sw.pos);
      speed = 2.5;
    }
    if (dir.lengthSq() > 1e-4) sw.pos.addScaledVector(dir.normalize(), speed * dt);
    sw.view.root.position.copy(sw.pos);
    sw.view.root.rotation.y = yawTo(sw.pos, near.a.feet);
    if (dist < 1.0 && sw.stun <= 0 && near.a.invuln <= 0) {
      this.w.hurt(near.a, sw.pos);
      sw.retreat = 1.0;
    }
    if (Math.random() < dt * 20) this.w.fx.midge(sw.pos);
  }

  private easterEggs(t: number) {
    const w = this.w;
    for (const pc of this.postcards) {
      if (pc.found) continue;
      pc.view.animate(t + pc.at.x);
      const who = w.actors.find((a) => flat(a.feet, pc.at) < 1.2 && Math.abs(a.feet.y + 1 - pc.at.y) < 1.5);
      if (!who) continue;
      pc.found = true;
      pc.view.root.visible = false;
      this.postcardsFound++;
      w.fx.sparkle(pc.at, "#ffe28a", 18);
      w.fx.hearts3(pc.at, 3);
      w.buzz(who.hero, 50);
      w.hud.showPostcard(pc.title, pc.text, this.postcardsFound, this.postcards.length);
      if (this.postcardsFound === this.postcards.length) this.queue("allPostcards");
    }
    // Ciuffo's comment on the seven-layer map, once the intro is over and both are near him
    if (this.said.has("intro") && this.lines.length === 0 && w.actors.every((a) => flat(a.feet, this.ciuffoPos) < 4)) this.queue("ciuffoMap");
    if (w.actors.some((a) => Math.hypot(a.feet.x - HIRE_CAR.x, a.feet.z - HIRE_CAR.z) < 3.5)) this.queue("car");
  }

  /** postcards found / total, for the end card */
  get postcardScore(): [number, number] {
    return [this.postcardsFound, this.postcards.length];
  }

  private storyTriggers() {
    const a = this.w.actors;
    const minZ = Math.min(a[0].feet.z, a[1].feet.z);
    if (minZ < -10 && !this.gateBox.done) {
      this.queue("gate");
      this.setStage("gate");
    }
    if (minZ < SPOTS.gate.z - 4 && this.gateBox.done && !this.said.has("midges")) {
      this.queue("midges");
      for (const s of this.swarms) s.active = true;
    }
    const swarmsLeft = this.swarms.some((s) => !s.dead);
    if (this.said.has("midges") && !swarmsLeft && !this.said.has("midgesDone")) {
      this.queue("midgesDone");
      this.thaw("midges");
      this.cheer();
      this.setStage("sheep");
    }
    if (minZ < PLAZA.z0 + 2 && !this.said.has("sheep")) {
      this.queue("sheep");
      if (!swarmsLeft || !this.said.has("midges")) this.setStage("sheep");
    }
    const frozenLeft = this.sheep.some((s) => s.mood !== "calm");
    if (this.said.has("sheep") && !frozenLeft && !this.said.has("sheepDone")) {
      this.queue("sheepDone");
      this.thaw("sheep");
      this.cheer();
      this.setStage("scale");
    }
    if (minZ < ESPLANADE.z0 + 3 && !this.said.has("scale")) {
      this.queue("scale");
      if (!frozenLeft && !this.scaleFull) this.setStage("scale");
    }
    if (minZ < SPOTS.finish && this.bridgeDown >= 1 && !this.finished) {
      this.finished = true;
      this.cheer();
      this.thawProgress = 1;
      // the Cailleach's farewell over the castle, then the chapter card
      this.w.cinematic(
        [
          {
            from: [[0, 3, -116], [0, 14, -145]],
            to: [[0, 8, -104], [0, 20, -150]],
            dur: 6,
            say: { who: "Cailleach", text: "Due cuori caldi nella MIA città? Che schifo. Ci vediamo a Pitlochry, colombelle." },
          },
          {
            from: [[0, 2.2, -116.5], [0, 1.2, -121]],
            to: [[0, 1.8, -117.8], [0, 1.2, -121]],
            dur: 4,
            say: { who: "Ciuffo", text: "Uh, permalosa. E ricordatevi: a Kilchoan il distributore è chiuso. Il pieno fatelo a Mallaig." },
          },
        ],
        () => {
          const [found, total] = this.postcardScore;
          this.w.hud.showCard(
            "Capitolo 1 completato",
            "Edimburgo",
            `Il cancello è aperto, i moscerini spariti, le pecore felici. Cartoline trovate: ${found} di ${total}. Prossima fermata: Pitlochry.`,
          );
        },
      );

    }
  }

  private checkpoints() {
    const a = this.w.actors;
    const minZ = Math.min(a[0].feet.z, a[1].feet.z);
    for (let i = this.checkpoint + 1; i < SPOTS.checkpoints.length; i++) {
      const cp = SPOTS.checkpoints[i];
      if (minZ < cp.z) {
        this.checkpoint = i;
        this.w.setCheckpoint(new THREE.Vector3(...cp.at));
      }
    }
  }

  private hints(dt: number) {
    if (this.lines.length || this.w.inCinema() || this.stage === "intro") return; // never talk over someone
    this.stageT += dt;
    const list = HINTS[this.stage];
    const next = list?.[this.hintsGiven];
    if (!next || this.stageT < next[0]) return;
    this.hintsGiven++;
    this.lines.push({ who: "Ciuffo", text: next[1] });
    this.showLine();
  }

  /**
   * What to show over the world for a hero: a "hold the ability" button when
   * Luca stands right at a box he could hack. Nothing tells you what to do
   * from afar: you find out by getting close.
   */
  marker(hero: HeroIndex): { pos: THREE.Vector3; kind: "hold" | "locked"; progress: number } | null {
    if (hero !== 0) return null;
    const luca = this.w.actors[0];
    for (const b of this.boxes) {
      if (b.done || flat(luca.feet, b.pos) > HACK_RANGE) continue;
      return { pos: b.pos.clone().add(new THREE.Vector3(0, 1.9, 0)), kind: b.locked ? "locked" : "hold", progress: b.progress };
    }
    return null;
  }
}
