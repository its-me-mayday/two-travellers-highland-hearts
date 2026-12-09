// Merge thousands of static pieces into one mesh per material: a city of
// boxes would otherwise cost a draw call per window, twice (split-screen).

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export class Batcher {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();

  /** Add a copy of `geo` placed at p, rotated by r (radians), scaled by s. */
  add(
    geo: THREE.BufferGeometry,
    material: THREE.Material,
    p: [number, number, number],
    r: [number, number, number] = [0, 0, 0],
    s: [number, number, number] = [1, 1, 1],
  ) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    // merged meshes need the same attributes everywhere
    for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal" && name !== "uv") g.deleteAttribute(name);
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position.count) * 2), 2));
    this.m.compose(new THREE.Vector3(...p), this.q.setFromEuler(this.e.set(...r)), new THREE.Vector3(...s));
    g.applyMatrix4(this.m);
    let list = this.parts.get(material);
    if (!list) this.parts.set(material, (list = []));
    list.push(g);
  }

  /** Axis-aligned box from min/max corners. */
  box(material: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    this.add(UNIT_BOX, material, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [0, 0, 0], [Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)]);
  }

  build(opts: { castShadow?: boolean; receiveShadow?: boolean } = {}): THREE.Group {
    const group = new THREE.Group();
    for (const [material, geos] of this.parts) {
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = opts.castShadow ?? true;
      mesh.receiveShadow = opts.receiveShadow ?? true;
      group.add(mesh);
      geos.forEach((g) => g.dispose());
    }
    this.parts.clear();
    return group;
  }
}

export const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
