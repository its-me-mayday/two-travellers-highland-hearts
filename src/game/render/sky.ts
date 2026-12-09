// Sky dome with a warm horizon, drifting clouds and circling gulls.

import * as THREE from "three";
import { seeded } from "./materials";

export const SKY = {
  top: "#6f9cc4",
  horizon: "#efe3cf",
  fog: "#dcd8cc",
} as const;

export interface SkyView {
  group: THREE.Group;
  update(t: number, center: THREE.Vector3): void;
}

function dome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(400, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(SKY.top) },
      horizon: { value: new THREE.Color(SKY.horizon) },
      sunDir: { value: new THREE.Vector3(0.45, 0.5, 0.35).normalize() },
    },
    vertexShader: `varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 c = mix(horizon, top, pow(h, 0.55));
        float sun = max(0.0, dot(vDir, sunDir));
        c += vec3(1.0, 0.85, 0.6) * (pow(sun, 400.0) * 1.2 + pow(sun, 12.0) * 0.18);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return mesh;
}

function cloud(r: () => number): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.MeshToonMaterial({ color: "#fbf8f2", transparent: true, opacity: 0.95 });
  const n = 4 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const s = 5 + r() * 7;
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), m);
    puff.position.set((i - n / 2) * 6 + r() * 4, r() * 3, r() * 6 - 3);
    puff.scale.y = 0.55;
    g.add(puff);
  }
  return g;
}

function gull(): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: "#f6f4ef", side: THREE.DoubleSide });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.4, 3, 6), m);
  body.rotation.z = Math.PI / 2;
  g.add(body);
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.9), m);
    wing.geometry.translate(0, 0, 0);
    wing.rotation.x = Math.PI / 2;
    wing.position.z = side * 0.45;
    wing.name = side < 0 ? "wingL" : "wingR";
    const pivot = new THREE.Group();
    pivot.add(wing);
    pivot.name = side < 0 ? "pivotL" : "pivotR";
    g.add(pivot);
  }
  return g;
}

export function buildSky(): SkyView {
  const group = new THREE.Group();
  group.add(dome());
  const r = seeded(5);

  const clouds: { g: THREE.Group; speed: number }[] = [];
  for (let i = 0; i < 16; i++) {
    const g = cloud(r);
    g.position.set((r() - 0.5) * 500, 70 + r() * 40, (r() - 0.5) * 500);
    g.rotation.y = r() * Math.PI;
    group.add(g);
    clouds.push({ g, speed: 1.5 + r() * 2 });
  }

  const gulls: { g: THREE.Group; r: number; h: number; s: number; o: number; c: THREE.Vector3 }[] = [];
  for (let i = 0; i < 7; i++) {
    const g = gull();
    group.add(g);
    gulls.push({
      g,
      r: 10 + r() * 18,
      h: 16 + r() * 14,
      s: 0.15 + r() * 0.15,
      o: r() * Math.PI * 2,
      c: new THREE.Vector3((r() - 0.5) * 40, 0, -20 - r() * 80),
    });
  }

  return {
    group,
    update(t, center) {
      // the dome follows the viewer pair so it never ends
      (group.children[0] as THREE.Mesh).position.copy(center);
      for (const c of clouds) {
        c.g.position.x += c.speed * 0.016;
        if (c.g.position.x > center.x + 260) c.g.position.x = center.x - 260;
      }
      for (const gl of gulls) {
        const a = t * gl.s + gl.o;
        gl.g.position.set(gl.c.x + Math.cos(a) * gl.r, gl.h + Math.sin(a * 2) * 1.5, gl.c.z + Math.sin(a) * gl.r);
        gl.g.rotation.set(0.3, -(a + Math.PI / 2), 0, "YXZ"); // nose along the circle, banking in
        const flap = Math.sin(t * 7 + gl.o) * 0.6;
        (gl.g.getObjectByName("pivotL") as THREE.Object3D).rotation.x = flap;
        (gl.g.getObjectByName("pivotR") as THREE.Object3D).rotation.x = -flap;
      }
    },
  };
}
