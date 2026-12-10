// The game on the screen: two travellers in vertical split-screen, fixed-step
// physics, third-person cameras, and the current chapter (Edinburgh).

import * as THREE from "three";
import type { HeroIndex, PadInput } from "../shared/protocol";
import { HERO_LOOKS } from "../shared/look";
import { EDINBURGH, OBJECTIVES } from "./sim/edinburgh";
import type { Level } from "./sim/level";
import { MOVE, angleDiff, landMotion, newMotion, stepMotion } from "./sim/movement";
import { CAM, camOffset, newRig, stepCamera, type CamRig, type Look } from "./sim/camera";
import { Physics, initPhysics, type Body } from "./physics";
import { buildCity } from "./render/city";
import { buildSky, SKY } from "./render/sky";
import { Fx } from "./render/fx";
import { wind } from "./render/materials";
import { buildHero } from "./render/hero";
import { Hud } from "./hud";
import { Chapter1, MAX_HEARTS, type Actor, type World } from "./chapter1";
import { Cinema, type Shot } from "./cinema";

/** Load the physics WASM early. */
export const warmUp = initPhysics;

const STEP = 1 / 60;
const MAX_STEPS = 5;
const tmpAim = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const tmpBody = new THREE.Vector3();
const tmpCam = new THREE.Vector3();
/** extra pitch to try, in order, when a wall hides the traveller */
const PITCH_BOOSTS = [0, 0.3, 0.6, 0.9];

interface Traveller extends Actor {
  body: Body;
  /** last place we stood safely, for respawning after a fall */
  safe: THREE.Vector3;
  safeTimer: number;
  rig: CamRig;
  /** look input received but not yet applied: phones send at ~30 Hz, the screen smooths it */
  lookBuf: { dx: number; dy: number };
  camera: THREE.PerspectiveCamera;
  camTarget: THREE.Vector3;
  /** current camera distance from the aim point (shorter when a wall is in the way) */
  camDist: number;
  /** extra pitch to see over a wall */
  camBoost: number;
  idleT: number;
  lastFacing: number;
  turn: number;
  prevAction: boolean;
  prevAbility: boolean;
  prevJump: boolean;
  /** blinking after a hit (not the same as being untouchable during a cutscene) */
  blinkT: number;
}

export interface GameHooks {
  /** current input for a hero (phone + keyboard) */
  input(hero: HeroIndex): PadInput;
  /** camera look since the last frame (phone drag + keyboard) */
  look(hero: HeroIndex, dt: number): Look;
  /** short vibration on that hero's phone */
  buzz(hero: HeroIndex, ms: number): void;
  /** a line for the phone's status bar */
  hint(hero: HeroIndex, text: string): void;
}

export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private sun: THREE.DirectionalLight;
  private sky: ReturnType<typeof buildSky>;
  private fx: Fx;
  private hud: Hud;
  private physics: Physics;
  private travellers: Traveller[];
  private chapter: Chapter1;
  private checkpoint: THREE.Vector3;
  private running = false;
  private paused = false;
  private last = 0;
  private acc = 0;
  private raf = 0;
  private clock = 0;
  private cinema: Cinema;
  private tmpV = new THREE.Vector3();

  static async create(container: HTMLElement, hooks: GameHooks, level: Level = EDINBURGH): Promise<Game> {
    await initPhysics();
    return new Game(container, hooks, level);
  }

  private constructor(
    private container: HTMLElement,
    private hooks: GameHooks,
    private level: Level,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setScissorTest(true);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.prepend(this.renderer.domElement);

    // light: a low northern sun and a cool sky
    const scene = this.scene;
    scene.fog = new THREE.Fog(SKY.fog, 45, 230);
    scene.add(new THREE.HemisphereLight("#e6eeff", "#8a7d63", 1.25));
    this.sun = new THREE.DirectionalLight("#ffe7c4", 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -34;
    sc.right = sc.top = 34;
    sc.near = 1;
    sc.far = 140;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.02;
    scene.add(this.sun, this.sun.target);

    this.sky = buildSky();
    scene.add(this.sky.group);
    const city = buildCity();
    scene.add(city.group);
    this.fx = new Fx(city.smokers);
    scene.add(this.fx.group);
    this.hud = new Hud(container);
    this.cinema = new Cinema(
      (shot) => {
        if (shot.say) this.hud.say(shot.say.who, shot.say.text);
        if (shot.card) this.hud.showCard(shot.card.kicker, shot.card.title, shot.card.sub);
        else this.hud.hideCard();
      },
      (playing, skippable) => {
        this.hud.setCinema(playing, skippable);
        if (!playing) {
          this.hud.say(null, "");
          this.hud.hideCard();
        }
        for (const h of [0, 1] as const) hooks.hint(h, playing ? "Guardate lo schermo…" : OBJECTIVES[this.chapter?.stage ?? "intro"]);
      },
    );

    this.physics = new Physics(level);
    this.checkpoint = new THREE.Vector3(...level.spawn[0]).lerp(new THREE.Vector3(...level.spawn[1]), 0.5);
    this.travellers = ([0, 1] as const).map((hero) => this.spawn(hero));

    const world: World = {
      scene,
      physics: this.physics,
      fx: this.fx,
      hud: this.hud,
      actors: this.travellers,
      buzz: (h, ms) => hooks.buzz(h, ms),
      phoneHint: (h, text) => hooks.hint(h, text),
      setCheckpoint: (at) => this.checkpoint.copy(at),
      hurt: (a, from) => this.hurt(a as Traveller, from),
      cinematic: (shots: Shot[], onDone?: () => void) => this.cinema.play({ shots, skippable: false, onDone }),
      inCinema: () => this.cinema.playing,
      place: (hero, at, facing) => {
        this.teleport(hero, at.x, at.y, at.z);
        const t = this.travellers[hero];
        t.motion = newMotion(facing);
        t.rig.yaw = facing;
      },
    };
    this.chapter = new Chapter1(world);
    // the opening film, then the chapter begins
    this.cinema.play({ shots: this.chapter.introShots(), skippable: true, onDone: () => this.chapter.begin() });

    addEventListener("resize", () => this.resize());
    this.resize();
  }

  private spawn(hero: HeroIndex): Traveller {
    const at = this.level.spawn[hero];
    const view = buildHero(HERO_LOOKS[hero], hero === 0 ? "luca" : "nicole");
    this.scene.add(view.root);
    const feet = new THREE.Vector3(...at);
    const t: Traveller = {
      hero,
      body: this.physics.addTraveller(at),
      motion: newMotion(this.level.spawnYaw),
      view,
      feet,
      input: { x: 0, y: 0, jump: false, action: false, ability: false },
      pose: "none",
      poseT: 0,
      poseLeft: 0,
      hearts: MAX_HEARTS,
      invuln: 0,
      pressedAction: false,
      pressedAbility: false,
      cooldown: 0,
      safe: feet.clone(),
      safeTimer: 0,
      rig: newRig(this.level.spawnYaw),
      lookBuf: { dx: 0, dy: 0 },
      camera: new THREE.PerspectiveCamera(55, 1, 0.1, 900),
      camTarget: feet.clone(),
      camDist: 99,
      camBoost: 0,
      idleT: 0,
      lastFacing: this.level.spawnYaw,
      turn: 0,
      prevAction: false,
      prevAbility: false,
      prevJump: false,
      blinkT: 0,
    };
    view.root.position.copy(feet);
    view.root.rotation.y = t.motion.facing;
    this.placeCamera(t, 1);
    return t;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      if (!this.paused) this.update(dt);
      this.render();
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.running = false;
  }

  setPaused(p: boolean) {
    this.paused = p;
  }

  /** Feet position of a hero (for tests and the HUD). */
  where(hero: HeroIndex): THREE.Vector3 {
    return this.travellers[hero].feet.clone();
  }

  /** Camera yaw and pitch of a hero (for tests). */
  cameraOf(hero: HeroIndex): { yaw: number; pitch: number } {
    const r = this.travellers[hero].rig;
    return { yaw: r.yaw, pitch: r.pitch };
  }

  /** Move a hero (debugging and tests). */
  teleport(hero: HeroIndex, x: number, y: number, z: number) {
    const t = this.travellers[hero];
    const p = new THREE.Vector3(x, y, z);
    this.physics.teleport(t.body, p);
    t.feet.copy(p);
    t.camTarget.copy(p);
  }

  /** Chapter state, for tests. */
  get stage() {
    return this.chapter.stage;
  }

  // ---- test hooks: scripted input and fast-forward without rendering
  private override: (Partial<PadInput> | null)[] = [null, null];

  /** Force a hero's input (tests); null gives control back to the phone. */
  debugInput(hero: HeroIndex, input: Partial<PadInput> | null) {
    this.override[hero] = input;
  }

  /** Run the simulation for `seconds` of game time, as fast as possible. */
  advance(seconds: number) {
    const n = Math.round(seconds * 30);
    for (let i = 0; i < n; i++) this.update(1 / 30);
  }

  /** Skip whatever cutscene is playing (tests). */
  skipCinema() {
    for (let i = 0; i < 100 && this.cinema.playing; i++) this.cinema.update(99);
  }

  /** A peek at the chapter, for tests. */
  debugState() {
    return this.chapter.debugState();
  }

  private update(dt: number) {
    this.clock += dt;
    wind.time.value = this.clock;

    for (const t of this.travellers) {
      const o = this.override[t.hero];
      t.input = o ? { x: 0, y: 0, jump: false, action: false, ability: false, ...o } : this.hooks.input(t.hero);
      if (this.cinema.playing) {
        // during a cutscene the pads only skip it
        if (t.input.jump && !t.prevJump) this.cinema.skip();
        t.prevJump = t.input.jump;
        t.input = { x: 0, y: 0, jump: false, action: false, ability: false };
        t.invuln = Math.max(t.invuln, 0.5);
      } else t.prevJump = t.input.jump;
      t.pressedAction = t.input.action && !t.prevAction;
      t.pressedAbility = t.input.ability && !t.prevAbility;
      t.prevAction = t.input.action;
      t.prevAbility = t.input.ability;
      t.poseT += dt;
      t.poseLeft = Math.max(0, t.poseLeft - dt);
      t.invuln = Math.max(0, t.invuln - dt);
      t.blinkT = Math.max(0, t.blinkT - dt);
    }

    this.acc += dt;
    let steps = 0;
    while (this.acc >= STEP && steps < MAX_STEPS) {
      this.fixedStep(STEP);
      this.acc -= STEP;
      steps++;
    }
    if (steps === MAX_STEPS) this.acc = 0;

    this.cinema.update(dt);
    this.chapter.frame(dt);

    for (const t of this.travellers) {
      const speed = Math.min(1, Math.hypot(t.motion.vx, t.motion.vz) / MOVE.speed);
      t.turn = t.turn * 0.8 + (angleDiff(t.lastFacing, t.motion.facing) / dt) * 0.2;
      t.lastFacing = t.motion.facing;
      t.idleT = speed < 0.05 && t.pose === "none" ? t.idleT + dt : 0;

      const look = this.hooks.look(t.hero, dt);
      t.lookBuf.dx += look.dx;
      t.lookBuf.dy += look.dy;
      const k = 1 - Math.exp(-dt * 28);
      const dx = Math.abs(t.lookBuf.dx) < 1e-4 ? t.lookBuf.dx : t.lookBuf.dx * k;
      const dy = Math.abs(t.lookBuf.dy) < 1e-4 ? t.lookBuf.dy : t.lookBuf.dy * k;
      t.lookBuf.dx -= dx;
      t.lookBuf.dy -= dy;
      if (look.recenter) t.lookBuf.dx = t.lookBuf.dy = 0;
      stepCamera(t.rig, { dx, dy, recenter: look.recenter }, t.motion.facing, speed, dt);

      t.view.root.position.copy(t.feet);
      t.view.root.rotation.y = t.motion.facing;
      const { footstep } = t.view.animate(dt, {
        speed,
        grounded: t.motion.grounded,
        vy: t.motion.vy,
        turn: t.turn,
        pose: t.pose,
        poseT: t.poseT,
        idleT: t.idleT,
        hurtFlash: t.blinkT > 0,
      });
      if (footstep && speed > 0.6) this.fx.dust(t.feet.clone().add(new THREE.Vector3(0, 0.05, 0)), 1);
      this.placeCamera(t, dt);
      this.hud.setHearts(t.hero, t.hearts, MAX_HEARTS);
      this.updateMarker(t);
    }

    const mid = this.travellers[0].feet.clone().lerp(this.travellers[1].feet, 0.5);
    this.sun.position.copy(mid).add(new THREE.Vector3(30, 46, 22));
    this.sun.target.position.copy(mid);
    this.sky.update(this.clock, mid);
    this.fx.frost += (this.chapter.frost - this.fx.frost) * Math.min(1, dt);
    // the sun comes out as the city thaws
    const warm = 1 - this.fx.frost;
    this.sun.intensity = 2.3 + warm * 0.9;
    this.sun.color.setRGB(1, 0.88 + warm * 0.06, 0.74 + warm * 0.04);
    this.fx.update(dt, mid, this.clock);
    this.hud.update(dt);
  }

  private fixedStep(dt: number) {
    for (const t of this.travellers) {
      // no walking while hacking or hurt; slow while waving the flag
      const busy = t.pose === "hack" || t.pose === "hurt" || t.pose === "caber" || t.pose === "hug";
      const input = busy ? { ...t.input, x: 0, y: 0, jump: false } : t.pose === "flag" ? { ...t.input, x: t.input.x * 0.8, y: t.input.y * 0.8 } : t.input;
      const want = stepMotion(t.motion, input, t.rig.yaw, dt);
      const res = this.physics.move(t.body, want);
      const impact = landMotion(t.motion, want, res.moved, res.grounded);
      t.feet.copy(res.feet);

      if (impact > 6) {
        t.view.land(impact / 18);
        this.fx.dust(t.feet.clone(), Math.min(10, Math.round(impact / 2)));
      }
      if (impact > 15) this.hooks.buzz(t.hero, 40);
      if (t.motion.jumped) {
        this.hooks.buzz(t.hero, 15);
        this.fx.dust(t.feet.clone(), 3);
      }

      if (t.motion.grounded) {
        t.safeTimer += dt;
        if (t.safeTimer > 0.5) {
          t.safe.copy(t.feet);
          t.safeTimer = 0;
        }
      }
      if (t.feet.y < this.level.killY) this.respawn(t, false);
    }
    this.chapter.fixed(dt);
    this.physics.step(dt);
  }

  /** project the chapter's world marker (e.g. "hold to hack") into this player's half */
  private updateMarker(t: Traveller) {
    const m = this.cinema.playing ? null : this.chapter.marker(t.hero);
    if (!m) return this.hud.setMarker(t.hero, null);
    const v = this.tmpV.copy(m.pos).project(t.camera);
    if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) return this.hud.setMarker(t.hero, null);
    const w = this.container.clientWidth / 2;
    const h = this.container.clientHeight;
    this.hud.setMarker(t.hero, { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, kind: m.kind, progress: m.progress });
  }

  private hurt(t: Traveller, from: THREE.Vector3) {
    if (t.invuln > 0) return;
    this.hud.hurt(t.hero);
    t.hearts -= 1;
    t.invuln = 1.5;
    t.blinkT = 1.5;
    t.pose = "hurt";
    t.poseT = 0;
    t.poseLeft = 0.45;
    const away = new THREE.Vector3(t.feet.x - from.x, 0, t.feet.z - from.z);
    if (away.lengthSq() < 1e-4) away.set(Math.random() - 0.5, 0, Math.random() - 0.5);
    away.normalize();
    t.motion.vx = away.x * 7;
    t.motion.vz = away.z * 7;
    t.motion.vy = 5;
    t.motion.grounded = false;
    this.hooks.buzz(t.hero, 140);
    this.fx.sparkle(t.feet.clone().add(new THREE.Vector3(0, 1.2, 0)), "#ff6a6a", 8);
    if (t.hearts <= 0) setTimeout(() => this.respawn(t, true), 450);
  }

  private respawn(t: Traveller, atCheckpoint: boolean) {
    const other = this.travellers[1 - t.hero];
    // a fall: land next to the partner if they're on solid ground, otherwise at our last safe spot.
    // out of hearts: back to the last checkpoint.
    const to = atCheckpoint
      ? this.checkpoint.clone().add(new THREE.Vector3(t.hero === 0 ? -1 : 1, 0, 0))
      : other.motion.grounded && other.feet.y > this.level.killY
        ? other.feet.clone().add(new THREE.Vector3(0, 0.5, 0))
        : t.safe.clone();
    to.y += 0.2;
    this.physics.teleport(t.body, to);
    t.feet.copy(to);
    t.motion = newMotion(t.motion.facing);
    t.motion.grounded = false;
    t.hearts = MAX_HEARTS;
    t.invuln = 1.5;
    this.fx.sparkle(to.clone().add(new THREE.Vector3(0, 1, 0)), "#ffffff", 14);
    this.hooks.buzz(t.hero, 120);
  }

  private placeCamera(t: Traveller, dt: number) {
    // smooth the target, but not so much that jumps feel floaty
    const k = 1 - Math.exp(-dt * 10);
    t.camTarget.x += (t.feet.x - t.camTarget.x) * k;
    t.camTarget.z += (t.feet.z - t.camTarget.z) * k;
    t.camTarget.y += (t.feet.y - t.camTarget.y) * (1 - Math.exp(-dt * 4));

    const aim = tmpAim.set(t.camTarget.x, t.camTarget.y + CAM.aim, t.camTarget.z);
    // Line of sight is checked from the body, not the head: seeing only a head
    // over a ledge isn't enough. If a wall is in the way, first look from higher
    // up (over the wall), and only then pull the camera in.
    const body = tmpBody.set(t.feet.x, t.feet.y + 0.4, t.feet.z);
    const pitchWith = (boost: number) => Math.min(CAM.maxPitch + 0.2, t.rig.pitch + boost);
    const clearance = (boost: number) => {
      const o = camOffset(t.rig.yaw, pitchWith(boost));
      const to = tmpCam.set(aim.x + o.x * CAM.distance, aim.y + o.y * CAM.distance, aim.z + o.z * CAM.distance).sub(body);
      const len = to.length();
      return this.physics.rayToLevel(body, to.divideScalar(len), len) / len;
    };
    let boost = PITCH_BOOSTS[PITCH_BOOSTS.length - 1];
    let bestSeen = -1;
    for (const b of PITCH_BOOSTS) {
      const seen = clearance(b);
      if (seen > 0.97) {
        boost = b;
        break;
      }
      if (seen > bestSeen) {
        bestSeen = seen;
        boost = b;
      }
    }
    const ease = 1 - Math.exp(-dt * 3);
    t.camBoost += (boost - t.camBoost) * (boost > t.camBoost ? 1 - Math.exp(-dt * 8) : ease);

    // never put the camera inside something: pull in in front of walls at once, ease back out
    const o = camOffset(t.rig.yaw, pitchWith(t.camBoost));
    const back = tmpDir.set(o.x, o.y, o.z);
    const free = Math.max(1.2, this.physics.rayToLevel(aim, back, CAM.distance) - 0.35);
    t.camDist = free < t.camDist ? free : t.camDist + (free - t.camDist) * ease;
    t.camera.position.copy(aim).addScaledVector(back, t.camDist);
    t.camera.lookAt(aim);
  }

  private resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    for (const t of this.travellers) {
      t.camera.aspect = w / 2 / h;
      t.camera.updateProjectionMatrix();
    }
    this.fx.setViewportHeight(h * this.renderer.getPixelRatio());
    this.cinema.resize(w, h);
  }

  private render() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (this.cinema.playing) {
      this.renderer.setViewport(0, 0, w, h);
      this.renderer.setScissor(0, 0, w, h);
      this.renderer.render(this.scene, this.cinema.camera);
      return;
    }
    const half = Math.floor(w / 2);
    for (const t of this.travellers) {
      const x = t.hero === 0 ? 0 : w - half;
      this.renderer.setViewport(x, 0, half, h);
      this.renderer.setScissor(x, 0, half, h);
      this.renderer.render(this.scene, t.camera);
    }
  }
}
