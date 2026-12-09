// Cutscenes: a list of camera shots, played full screen with letterbox bars.
// Each shot glides the camera from one position/target to another and can
// carry a line of dialogue, a location title or a title card.

import * as THREE from "three";
import type { Speaker } from "./hud";

type V3 = [number, number, number];

export interface Shot {
  /** camera position and look-at target at the start and the end of the shot */
  from: [V3, V3];
  to: [V3, V3];
  dur: number;
  say?: { who: Speaker; text: string };
  card?: { kicker: string; title: string; sub: string };
  fov?: number;
}

export interface Cut {
  shots: Shot[];
  skippable: boolean;
  onDone?: () => void;
}

const ease = (k: number) => k * k * (3 - 2 * k);

export class Cinema {
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 900);
  private cut: Cut | null = null;
  private i = 0;
  private t = 0;
  private started = -1;
  private queue: Cut[] = [];
  private p = new THREE.Vector3();
  private l = new THREE.Vector3();

  constructor(
    private onShot: (s: Shot) => void,
    private onState: (playing: boolean, skippable: boolean) => void,
  ) {}

  get playing(): boolean {
    return this.cut !== null;
  }

  play(cut: Cut) {
    if (this.cut) {
      this.queue.push(cut);
      return;
    }
    this.cut = cut;
    this.i = 0;
    this.t = 0;
    this.started = -1;
    this.onState(true, cut.skippable);
  }

  skip() {
    if (this.cut?.skippable) this.finish();
  }

  private finish() {
    const done = this.cut?.onDone;
    this.cut = null;
    this.onState(false, false);
    done?.();
    const next = this.queue.shift();
    if (next) this.play(next);
  }

  update(dt: number) {
    const cut = this.cut;
    if (!cut) return;
    let shot = cut.shots[this.i];
    if (this.started !== this.i) {
      this.started = this.i;
      this.onShot(shot);
    }
    this.t += dt;
    if (this.t >= shot.dur) {
      this.t = 0;
      this.i++;
      if (this.i >= cut.shots.length) return this.finish();
      shot = cut.shots[this.i];
      this.started = this.i;
      this.onShot(shot);
    }
    const k = ease(Math.min(1, this.t / shot.dur));
    this.p.set(...shot.from[0]).lerp(new THREE.Vector3(...shot.to[0]), k);
    this.l.set(...shot.from[1]).lerp(new THREE.Vector3(...shot.to[1]), k);
    this.camera.position.copy(this.p);
    this.camera.lookAt(this.l);
    const fov = shot.fov ?? 50;
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
}
