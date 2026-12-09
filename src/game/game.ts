// The game on the screen: two travellers, vertical split-screen, fixed-step physics.

import * as THREE from "three";
import type { HeroIndex, PadInput } from "../shared/protocol";
import { HERO_LOOKS } from "../shared/look";
import { MEADOW, type Level } from "./sim/level";
import { MOVE, landMotion, newMotion, stepMotion, type Motion } from "./sim/movement";
import { CAM, camOffset, newRig, stepCamera, type CamRig, type Look } from "./sim/camera";
import { Physics, initPhysics, type Body } from "./physics";
import { buildWorld, type WorldView } from "./render/world";
import { buildHero, type HeroView } from "./render/hero";

/** Load the physics WASM early. */
export const warmUp = initPhysics;

const STEP = 1 / 60;
const tmpAim = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const tmpBody = new THREE.Vector3();
const tmpCam = new THREE.Vector3();
/** extra pitch to try, in order, when a wall hides the traveller */
const PITCH_BOOSTS = [0, 0.3, 0.6, 0.9];
const MAX_STEPS = 5;

interface Traveller {
  hero: HeroIndex;
  body: Body;
  motion: Motion;
  view: HeroView;
  feet: THREE.Vector3;
  /** last place we stood safely, for respawning after a fall */
  safe: THREE.Vector3;
  safeTimer: number;
  rig: CamRig;
  /** look input received but not yet applied: phones send at ~30 Hz, the screen smooths it out */
  lookBuf: { dx: number; dy: number };
  camera: THREE.PerspectiveCamera;
  camTarget: THREE.Vector3;
  /** current camera distance from the aim point (shorter when a wall is in the way) */
  camDist: number;
  /** extra pitch to see over a wall */
  camBoost: number;
  input: PadInput;
}

export interface GameHooks {
  /** current input for a hero (phone + keyboard) */
  input(hero: HeroIndex): PadInput;
  /** camera look since the last frame (phone drag + keyboard) */
  look(hero: HeroIndex, dt: number): Look;
  /** short vibration on that hero's phone */
  buzz(hero: HeroIndex, ms: number): void;
}

export class Game {
  private renderer: THREE.WebGLRenderer;
  private world: WorldView;
  private physics: Physics;
  private travellers: Traveller[];
  private running = false;
  private paused = false;
  private last = 0;
  private acc = 0;
  private raf = 0;

  static async create(container: HTMLElement, hooks: GameHooks, level: Level = MEADOW): Promise<Game> {
    await initPhysics();
    return new Game(container, hooks, level);
  }

  private constructor(
    private container: HTMLElement,
    private hooks: GameHooks,
    private level: Level,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setScissorTest(true);
    container.prepend(this.renderer.domElement);

    this.world = buildWorld(level);
    this.physics = new Physics(level);
    this.travellers = ([0, 1] as const).map((hero) => this.spawn(hero));

    addEventListener("resize", () => this.resize());
    this.resize();
  }

  private spawn(hero: HeroIndex): Traveller {
    const at = this.level.spawn[hero];
    const view = buildHero(HERO_LOOKS[hero]);
    this.world.scene.add(view.root);
    const feet = new THREE.Vector3(...at);
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);
    const t: Traveller = {
      hero,
      body: this.physics.addTraveller(at),
      motion: newMotion(this.level.spawnYaw),
      view,
      feet,
      safe: feet.clone(),
      safeTimer: 0,
      rig: newRig(this.level.spawnYaw),
      lookBuf: { dx: 0, dy: 0 },
      camera,
      camTarget: feet.clone(),
      camDist: 99,
      camBoost: 0,
      input: { x: 0, y: 0, jump: false, action: false, ability: false },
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

  /** Camera yaw and pitch of a hero (for tests). */
  cameraOf(hero: HeroIndex): { yaw: number; pitch: number } {
    const r = this.travellers[hero].rig;
    return { yaw: r.yaw, pitch: r.pitch };
  }

  /** Feet position of a hero (for tests and the HUD). */
  where(hero: HeroIndex): THREE.Vector3 {
    return this.travellers[hero].feet.clone();
  }

  private update(dt: number) {
    for (const t of this.travellers) t.input = this.hooks.input(t.hero);

    this.acc += dt;
    let steps = 0;
    while (this.acc >= STEP && steps < MAX_STEPS) {
      this.fixedStep(STEP);
      this.acc -= STEP;
      steps++;
    }
    if (steps === MAX_STEPS) this.acc = 0;

    for (const t of this.travellers) {
      const speed = Math.min(1, Math.hypot(t.motion.vx, t.motion.vz) / MOVE.speed);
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
      t.view.animate(dt, speed, t.motion.grounded, t.motion.vy);
      this.placeCamera(t, dt);
    }
    const mid = this.travellers[0].feet.clone().lerp(this.travellers[1].feet, 0.5);
    this.world.followSun(mid);
  }

  private fixedStep(dt: number) {
    for (const t of this.travellers) {
      const want = stepMotion(t.motion, t.input, t.rig.yaw, dt);
      const res = this.physics.move(t.body, want);
      const impact = landMotion(t.motion, want, res.moved, res.grounded);
      t.feet.copy(res.feet);

      if (impact > 6) t.view.land(impact / 18);
      if (impact > 15) this.hooks.buzz(t.hero, 40);
      if (t.motion.jumped) this.hooks.buzz(t.hero, 15);

      // remember safe ground every half second
      if (t.motion.grounded) {
        t.safeTimer += dt;
        if (t.safeTimer > 0.5) {
          t.safe.copy(t.feet);
          t.safeTimer = 0;
        }
      }
      if (t.feet.y < this.level.killY) this.respawn(t);
    }
    this.physics.step(dt);
  }

  private respawn(t: Traveller) {
    const other = this.travellers[1 - t.hero];
    // land next to the partner if they're on solid ground, otherwise at our last safe spot
    const to = other.motion.grounded && other.feet.y > this.level.killY ? other.feet.clone().add(new THREE.Vector3(0, 0.5, 0)) : t.safe.clone();
    to.y += 0.2;
    this.physics.teleport(t.body, to);
    t.feet.copy(to);
    t.motion = newMotion(t.motion.facing);
    t.motion.grounded = false;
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
    // looking up from below, the ground is close: shorten the arm instead of digging in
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
  }

  private render() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const half = Math.floor(w / 2);
    for (const t of this.travellers) {
      const x = t.hero === 0 ? 0 : w - half;
      this.renderer.setViewport(x, 0, half, h);
      this.renderer.setScissor(x, 0, half, h);
      this.renderer.render(this.world.scene, t.camera);
    }
  }
}

