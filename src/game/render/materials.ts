// Shared look: toon materials, wind (vertex sway) and procedural textures.

import * as THREE from "three";
import { toonGradient } from "./driver";
import { seeded } from "../sim/random";

export { seeded };

/** One clock for everything that moves in the wind; the game advances it. */
export const wind = { time: { value: 0 } };

const cache = new Map<string, THREE.MeshToonMaterial>();

/** Cached toon material per colour (the level reuses a few dozen colours thousands of times). */
export function mat(color: string): THREE.MeshToonMaterial {
  let m = cache.get(color);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() });
    cache.set(color, m);
  }
  return m;
}

/**
 * Make a material sway in the wind. `amount` is how far the top moves (m);
 * the sway grows with height above `base`, so roots and poles stay put.
 * kind "cloth" ripples along x (flags, bunting); "plant" bends the tips.
 */
export function windy<T extends THREE.Material>(m: T, kind: "cloth" | "plant", amount: number, base = 0): T {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = wind.time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace(
        "#include <begin_vertex>",
        kind === "cloth"
          ? `#include <begin_vertex>
             float k = clamp(position.x * 1.2, 0.0, 3.0);
             transformed.z += sin(uTime * 6.0 - position.x * 4.0 + position.y * 1.5) * ${amount.toFixed(3)} * k;
             transformed.y += sin(uTime * 4.0 - position.x * 3.0) * ${(amount * 0.3).toFixed(3)} * k;`
          : `#include <begin_vertex>
             #ifdef USE_INSTANCING
               vec3 wp = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
             #else
               vec3 wp = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
             #endif
             float h = max(0.0, position.y - ${base.toFixed(3)});
             float s = sin(uTime * 1.8 + wp.x * 0.35 + wp.z * 0.27) + 0.4 * sin(uTime * 3.7 + wp.x);
             transformed.x += s * h * ${amount.toFixed(3)};
             transformed.z += cos(uTime * 1.5 + wp.z * 0.3) * h * ${(amount * 0.6).toFixed(3)};`,
      );
  };
  // materials sharing a program must also share the patch
  m.customProgramCacheKey = () => `windy-${kind}-${amount}-${base}`;
  return m;
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat: [number, number]) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Rounded cobbles of slightly different greys: the Royal Mile setts. */
export function cobblesTexture(repeat: [number, number]): THREE.Texture {
  const r = seeded(11);
  return canvasTexture(
    256,
    256,
    (g) => {
      g.fillStyle = "#5b5750";
      g.fillRect(0, 0, 256, 256);
      const rows = 8;
      const h = 256 / rows;
      for (let row = 0; row < rows; row++) {
        let x = row % 2 ? -16 : 0;
        while (x < 256) {
          const w = 26 + r() * 14;
          const shade = 112 + Math.floor(r() * 40);
          g.fillStyle = `rgb(${shade + 6},${shade},${shade - 8})`;
          g.beginPath();
          g.roundRect(x + 2, row * h + 2, w - 4, h - 4, 7);
          g.fill();
          g.fillStyle = "rgba(255,255,255,0.08)";
          g.beginPath();
          g.roundRect(x + 4, row * h + 4, w - 10, (h - 8) / 2, 5);
          g.fill();
          x += w;
        }
      }
    },
    repeat,
  );
}

/** Big sandstone flags for the pavements. */
export function flagstonesTexture(repeat: [number, number]): THREE.Texture {
  const r = seeded(23);
  return canvasTexture(
    256,
    256,
    (g) => {
      g.fillStyle = "#8b8274";
      g.fillRect(0, 0, 256, 256);
      for (let row = 0; row < 4; row++) {
        let x = row % 2 ? -40 : 0;
        while (x < 256) {
          const w = 60 + r() * 40;
          const v = 150 + Math.floor(r() * 25);
          g.fillStyle = `rgb(${v + 10},${v},${v - 14})`;
          g.fillRect(x + 2, row * 64 + 2, w - 4, 60);
          x += w;
        }
      }
    },
    repeat,
  );
}

/** Fine gravel, for the Castle Esplanade. */
export function gravelTexture(repeat: [number, number]): THREE.Texture {
  const r = seeded(51);
  return canvasTexture(
    256,
    256,
    (g) => {
      g.fillStyle = "#cbbd9c";
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2600; i++) {
        const v = 150 + Math.floor(r() * 90);
        g.fillStyle = `rgba(${v},${v - 8},${v - 30},${0.35 + r() * 0.5})`;
        g.beginPath();
        g.arc(r() * 256, r() * 256, 0.8 + r() * 2.2, 0, Math.PI * 2);
        g.fill();
      }
    },
    repeat,
  );
}

/** Ashlar stone blocks, for the castle and the walls. */
export function ashlarTexture(repeat: [number, number], base = "#9d927f"): THREE.Texture {
  const r = seeded(37);
  const c = new THREE.Color(base);
  return canvasTexture(
    256,
    256,
    (g) => {
      g.fillStyle = "#6f675a";
      g.fillRect(0, 0, 256, 256);
      for (let row = 0; row < 8; row++) {
        let x = row % 2 ? -24 : 0;
        while (x < 256) {
          const w = 40 + r() * 30;
          const k = 0.9 + r() * 0.2;
          g.fillStyle = `rgb(${Math.min(255, c.r * 255 * k)},${Math.min(255, c.g * 255 * k)},${Math.min(255, c.b * 255 * k)})`;
          g.fillRect(x + 1.5, row * 32 + 1.5, w - 3, 29);
          x += w;
        }
      }
    },
    repeat,
  );
}

/** A painted shop sign. */
export function signTexture(text: string, bg: string, fg = "#f4e7c5"): THREE.Texture {
  const t = canvasTexture(
    512,
    160,
    (g) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, 512, 160);
      g.strokeStyle = fg;
      g.lineWidth = 6;
      g.strokeRect(12, 12, 488, 136);
      g.fillStyle = fg;
      g.font = "italic 700 64px Georgia, serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, 256, 84, 460);
    },
    [1, 1],
  );
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function texMat(map: THREE.Texture, color = "#ffffff"): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, map, gradientMap: toonGradient() });
}
