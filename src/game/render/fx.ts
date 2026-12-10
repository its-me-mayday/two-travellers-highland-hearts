// Particles: dust from footsteps, chimney smoke, ice shards, hearts, the camera
// flash, and the Cailleach's snow that thins out as the city thaws.

import * as THREE from "three";

function spriteTexture(draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const SOFT = () =>
  spriteTexture((g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.5, "rgba(255,255,255,0.6)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });

const HEART = () =>
  spriteTexture((g) => {
    g.fillStyle = "#fff";
    g.beginPath();
    g.moveTo(32, 56);
    g.bezierCurveTo(4, 36, 6, 10, 22, 10);
    g.bezierCurveTo(28, 10, 31, 14, 32, 18);
    g.bezierCurveTo(33, 14, 36, 10, 42, 10);
    g.bezierCurveTo(58, 10, 60, 36, 32, 56);
    g.fill();
  });

const STAR = () =>
  spriteTexture((g) => {
    g.fillStyle = "#fff";
    g.translate(32, 32);
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 4);
      g.beginPath();
      g.moveTo(0, -30);
      g.lineTo(5, 0);
      g.lineTo(0, 30);
      g.lineTo(-5, 0);
      g.fill();
    }
  });

interface P {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  grow: number;
  gravity: number;
  drag: number;
  r: number;
  g: number;
  b: number;
  alpha: number;
}

export interface Emit {
  at: THREE.Vector3;
  vel?: [number, number, number];
  /** random velocity added on each axis, ± */
  spread?: number;
  color?: string;
  size?: number;
  grow?: number;
  life?: number;
  gravity?: number;
  drag?: number;
  alpha?: number;
  count?: number;
}

class System {
  readonly points: THREE.Points;
  private ps: P[] = [];
  private pos: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  private geo: THREE.BufferGeometry;

  constructor(
    private max: number,
    map: THREE.Texture,
    blending: THREE.Blending,
  ) {
    this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute("color", new THREE.BufferAttribute(this.col, 4));
    this.geo.setAttribute("size", new THREE.BufferAttribute(this.size, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending,
      uniforms: { map: { value: map }, scale: { value: 400 } },
      vertexShader: `attribute float size; attribute vec4 color; varying vec4 vColor; uniform float scale;
        void main() {
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * scale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform sampler2D map; varying vec4 vColor;
        void main() {
          vec4 t = texture2D(map, gl_PointCoord);
          gl_FragColor = vec4(vColor.rgb, vColor.a * t.a);
          if (gl_FragColor.a < 0.01) discard;
        }`,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
  }

  /** viewport height in px, so particle sizes stay in metres */
  setScale(h: number) {
    (this.points.material as THREE.ShaderMaterial).uniforms.scale.value = h * 0.9;
  }

  emit(e: Emit) {
    const c = new THREE.Color(e.color ?? "#ffffff");
    const n = e.count ?? 1;
    const sp = e.spread ?? 0;
    for (let i = 0; i < n; i++) {
      if (this.ps.length >= this.max) this.ps.shift();
      const v = e.vel ?? [0, 0, 0];
      this.ps.push({
        x: e.at.x,
        y: e.at.y,
        z: e.at.z,
        vx: v[0] + (Math.random() - 0.5) * 2 * sp,
        vy: v[1] + (Math.random() - 0.5) * 2 * sp,
        vz: v[2] + (Math.random() - 0.5) * 2 * sp,
        age: 0,
        life: (e.life ?? 1) * (0.8 + Math.random() * 0.4),
        size: e.size ?? 0.3,
        grow: e.grow ?? 0,
        gravity: e.gravity ?? 0,
        drag: e.drag ?? 0,
        r: c.r,
        g: c.g,
        b: c.b,
        alpha: e.alpha ?? 1,
      });
    }
  }

  update(dt: number) {
    let n = 0;
    const keep: P[] = [];
    for (const p of this.ps) {
      p.age += dt;
      if (p.age >= p.life) continue;
      p.vy -= p.gravity * dt;
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d;
      p.vy *= d;
      p.vz *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const k = p.age / p.life;
      this.pos[n * 3] = p.x;
      this.pos[n * 3 + 1] = p.y;
      this.pos[n * 3 + 2] = p.z;
      this.col[n * 4] = p.r;
      this.col[n * 4 + 1] = p.g;
      this.col[n * 4 + 2] = p.b;
      // fade in quickly, out slowly
      this.col[n * 4 + 3] = p.alpha * Math.min(1, k * 8) * (1 - k * k);
      this.size[n] = p.size + p.grow * p.age;
      keep.push(p);
      n++;
    }
    this.ps = keep;
    this.geo.setDrawRange(0, n);
    for (const name of ["position", "color", "size"]) (this.geo.attributes[name] as THREE.BufferAttribute).needsUpdate = true;
  }
}

export class Fx {
  readonly group = new THREE.Group();
  private soft = new System(900, SOFT(), THREE.NormalBlending);
  private glow = new System(300, STAR(), THREE.AdditiveBlending);
  private hearts = new System(200, HEART(), THREE.NormalBlending);
  private snow: THREE.Points;
  private snowPos: Float32Array;
  private smokeTimer = 0;
  /** 1 = full Cailleach frost, 0 = thawed */
  frost = 1;
  private flashes: { light: THREE.PointLight; age: number }[] = [];

  constructor(private smokers: THREE.Vector3[] = []) {
    this.group.add(this.soft.points, this.glow.points, this.hearts.points);
    const n = 1400;
    this.snowPos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      this.snowPos[i * 3] = (Math.random() - 0.5) * 70;
      this.snowPos[i * 3 + 1] = Math.random() * 30;
      this.snowPos[i * 3 + 2] = (Math.random() - 0.5) * 70;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.snowPos, 3));
    this.snow = new THREE.Points(
      g,
      new THREE.PointsMaterial({ color: "#ffffff", size: 0.09, transparent: true, opacity: 0.85, depthWrite: false, map: SOFT() }),
    );
    this.snow.frustumCulled = false;
    this.group.add(this.snow);
  }

  setViewportHeight(h: number) {
    this.soft.setScale(h);
    this.glow.setScale(h);
    this.hearts.setScale(h);
  }

  dust(at: THREE.Vector3, n = 3) {
    this.soft.emit({ at, vel: [0, 0.6, 0], spread: 0.7, color: "#d8cbb0", size: 0.35, grow: 0.9, life: 0.6, drag: 3, alpha: 0.7, count: n });
  }

  ice(at: THREE.Vector3, n = 24) {
    this.glow.emit({ at, vel: [0, 2.5, 0], spread: 3, color: "#bfe6ff", size: 0.35, life: 0.9, gravity: 6, drag: 1, count: n });
    this.soft.emit({ at, vel: [0, 1, 0], spread: 1.2, color: "#e8f6ff", size: 0.6, grow: 1.4, life: 0.8, drag: 2, alpha: 0.6, count: n / 2 });
  }

  hearts3(at: THREE.Vector3, n = 6) {
    this.hearts.emit({ at, vel: [0, 1.8, 0], spread: 0.9, color: "#ff5c8a", size: 0.4, life: 1.4, gravity: -0.4, drag: 1.2, count: n });
  }

  sparkle(at: THREE.Vector3, color = "#ffe28a", n = 8) {
    this.glow.emit({ at, vel: [0, 1.2, 0], spread: 1.4, color, size: 0.28, life: 0.7, drag: 2, count: n });
  }

  /** camera flash: a burst of light and white stars */
  flash(at: THREE.Vector3, parent: THREE.Object3D) {
    this.glow.emit({ at, spread: 2.5, color: "#ffffff", size: 0.6, life: 0.35, drag: 4, count: 14 });
    const light = new THREE.PointLight("#fff6e0", 30, 9, 2);
    light.position.copy(at);
    parent.add(light);
    this.flashes.push({ light, age: 0 });
  }

  /** a firework: a bright burst that falls and fades */
  firework(at: THREE.Vector3, color: string) {
    this.glow.emit({ at, spread: 6, color, size: 0.9, life: 1.4, gravity: 3, drag: 1.6, count: 40 });
    this.glow.emit({ at, spread: 1, color: "#ffffff", size: 2.2, life: 0.25, count: 2 });
  }

  midge(at: THREE.Vector3) {
    this.soft.emit({ at, spread: 0.6, color: "#2a2630", size: 0.06, life: 0.5, count: 1 });
  }

  update(dt: number, center: THREE.Vector3, t: number) {
    this.soft.update(dt);
    this.glow.update(dt);
    this.hearts.update(dt);

    this.smokeTimer -= dt;
    if (this.smokeTimer <= 0) {
      this.smokeTimer = 0.18;
      for (const s of this.smokers) {
        if (s.distanceToSquared(center) > 90 * 90) continue;
        this.soft.emit({ at: s, vel: [0.5, 1.2, 0.2], spread: 0.2, color: "#d9d6d0", size: 0.7, grow: 1.6, life: 3.2, alpha: 0.55 });
      }
    }

    for (const f of this.flashes) {
      f.age += dt;
      f.light.intensity = Math.max(0, 30 * (1 - f.age / 0.25));
    }
    for (const f of this.flashes.filter((f) => f.age > 0.25)) f.light.removeFromParent();
    this.flashes = this.flashes.filter((f) => f.age <= 0.25);

    // snow falls in a box that follows the players
    (this.snow.material as THREE.PointsMaterial).opacity = 0.85 * this.frost;
    this.snow.visible = this.frost > 0.02;
    const p = this.snowPos;
    for (let i = 0; i < p.length; i += 3) {
      p[i + 1] -= dt * (0.9 + (i % 7) * 0.08);
      p[i] += Math.sin(t * 0.8 + i) * dt * 0.3;
      if (p[i + 1] < 0) p[i + 1] += 30;
    }
    this.snow.position.set(center.x, 0, center.z);
    // keep flakes wrapped around the centre
    this.snow.geometry.attributes.position.needsUpdate = true;
  }
}
