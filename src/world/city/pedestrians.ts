// Sidewalk life for the city: walkers that follow the kerb lines of the road
// graph. The figure is built from parts, one instanced mesh per material
// bucket, so a pedestrian has a face, hair, arms, trousers and shoes instead
// of one clay-coloured box with a ball on top.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { City } from './generator';

interface Walker {
  road: number;
  t: number;
  speed: number;
  side: 1 | -1;
  dir: 1 | -1;
  phase: number;
  height: number;
}

export interface PedestrianField {
  group: THREE.Group;
  update(dt: number, focus: THREE.Vector3): void;
  readonly count: number;
}

const COUNT = 90;
const VISIBLE_RANGE = 130;
const SHIRTS = [0xdfe7ee, 0xc9d8e4, 0xe8dcc4, 0x9fb3c8, 0xd8c6b4, 0xb9c4b0, 0xe4d3d3, 0x5d7a8c, 0x8a6f5a];
const SKIN = [0xa9744f, 0x8d5f3e, 0xc08a63, 0x7a4f34, 0xd7a377];
const TROUSERS = [0x2b3440, 0x1c1f24, 0x4a4a3f, 0x37455c, 0x6b6152];
const HAIR = [0x1a1512, 0x241c16, 0x3a2c20, 0x0f0d0b];

/** One material bucket of the figure, merged into a single geometry. */
function bucket(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? new THREE.BoxGeometry(0.1, 0.1, 0.1);
}

function box(w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

function sphere(r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, 14, 10);
  g.scale(sx, sy, sz);
  g.translate(x, y, z);
  return g;
}

function cyl(r: number, h: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, h, 10);
  g.translate(x, y, z);
  return g;
}

interface Figure {
  skin: THREE.BufferGeometry;
  shirt: THREE.BufferGeometry;
  trousers: THREE.BufferGeometry;
  shoes: THREE.BufferGeometry;
  hair: THREE.BufferGeometry;
}

/** A person, feet at y = 0, about 1.74 m tall. */
function figure(): Figure {
  const skinParts: THREE.BufferGeometry[] = [
    // neck and head
    cyl(0.048, 0.09, 0, 1.475, 0),
    sphere(0.105, 0, 1.6, 0, 1, 1.12, 1),
    // ears
    box(0.03, 0.05, 0.02, -0.104, 1.6, 0),
    box(0.03, 0.05, 0.02, 0.104, 1.6, 0),
    // nose
    box(0.028, 0.035, 0.03, 0, 1.585, 0.104),
    // hands
    box(0.072, 0.1, 0.09, -0.235, 0.86, 0),
    box(0.072, 0.1, 0.09, 0.235, 0.86, 0),
  ];
  const shirtParts: THREE.BufferGeometry[] = [
    // torso, tapered by two stacked boxes
    box(0.34, 0.4, 0.21, 0, 1.24, 0),
    box(0.31, 0.22, 0.2, 0, 0.95, 0),
    // shoulders and arms, hanging slightly away from the body
    box(0.1, 0.5, 0.11, -0.225, 1.1, 0),
    box(0.1, 0.5, 0.11, 0.225, 1.1, 0),
  ];
  const trouserParts: THREE.BufferGeometry[] = [
    box(0.3, 0.18, 0.2, 0, 0.83, 0),
    box(0.135, 0.72, 0.17, -0.085, 0.42, 0),
    box(0.135, 0.72, 0.17, 0.085, 0.42, 0),
  ];
  const shoeParts: THREE.BufferGeometry[] = [
    box(0.12, 0.075, 0.27, -0.085, 0.038, 0.03),
    box(0.12, 0.075, 0.27, 0.085, 0.038, 0.03),
  ];
  const hairParts: THREE.BufferGeometry[] = [
    // a cap of hair over the skull, plus the two eyes and brows
    sphere(0.108, 0, 1.625, -0.005, 1, 0.85, 1.02),
    box(0.022, 0.02, 0.014, -0.042, 1.612, 0.1),
    box(0.022, 0.02, 0.014, 0.042, 1.612, 0.1),
    box(0.05, 0.012, 0.012, -0.042, 1.638, 0.099),
    box(0.05, 0.012, 0.012, 0.042, 1.638, 0.099),
  ];
  return {
    skin: bucket(skinParts),
    shirt: bucket(shirtParts),
    trousers: bucket(trouserParts),
    shoes: bucket(shoeParts),
    hair: bucket(hairParts),
  };
}

export function createPedestrians(city: City): PedestrianField {
  const group = new THREE.Group();
  const fig = figure();
  const make = (geo: THREE.BufferGeometry, rough = 0.9): THREE.InstancedMesh => {
    const mat = new THREE.MeshStandardMaterial({ roughness: rough });
    const inst = new THREE.InstancedMesh(geo, mat, COUNT);
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    inst.castShadow = true;
    inst.frustumCulled = false;
    group.add(inst);
    return inst;
  };
  const skinMesh = make(fig.skin, 0.85);
  const shirtMesh = make(fig.shirt);
  const trouserMesh = make(fig.trousers);
  const shoeMesh = make(fig.shoes, 0.6);
  const hairMesh = make(fig.hair, 0.8);
  const parts = [skinMesh, shirtMesh, trouserMesh, shoeMesh, hairMesh];

  const walkers: Walker[] = [];
  const c = new THREE.Color();
  const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
  for (let i = 0; i < COUNT; i++) {
    walkers.push({
      road: Math.floor(Math.random() * city.roads.length),
      t: Math.random(),
      speed: 0.9 + Math.random() * 0.9,
      side: Math.random() < 0.5 ? -1 : 1,
      dir: Math.random() < 0.5 ? -1 : 1,
      phase: Math.random() * Math.PI * 2,
      height: 0.92 + Math.random() * 0.16,
    });
    skinMesh.setColorAt(i, c.setHex(pick(SKIN)));
    shirtMesh.setColorAt(i, c.setHex(pick(SHIRTS)));
    trouserMesh.setColorAt(i, c.setHex(pick(TROUSERS)));
    shoeMesh.setColorAt(i, c.setHex(pick([0x1a1a1a, 0x2a2118, 0x3a3a3a])));
    hairMesh.setColorAt(i, c.setHex(pick(HAIR)));
  }
  for (const p of parts) {
    if (p.instanceColor) p.instanceColor.needsUpdate = true;
  }

  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);

  // A walker that drifts out of sight hops onto a road near the player, so the
  // crowd is always where it can be seen without paying for the whole city.
  const reseed = (w: Walker, focus: THREE.Vector3): void => {
    let best = -1;
    let bestDist = Infinity;
    for (let attempt = 0; attempt < 40; attempt++) {
      const idx = Math.floor(Math.random() * city.roads.length);
      const r = city.roads[idx];
      const a = city.intersections[r.a];
      const b = city.intersections[r.b];
      const mx = (a.x + b.x) / 2;
      const mz = (a.z + b.z) / 2;
      const d = Math.hypot(mx - focus.x, mz - focus.z);
      if (d < bestDist) {
        bestDist = d;
        best = idx;
        if (d < 60) break;
      }
    }
    if (best >= 0) {
      w.road = best;
      w.t = 0.15 + Math.random() * 0.7;
    }
  };

  const update = (dt: number, focus: THREE.Vector3): void => {
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      let road = city.roads[w.road];
      const pa = city.intersections[road.a];
      const pb = city.intersections[road.b];
      if (Math.hypot((pa.x + pb.x) / 2 - focus.x, (pa.z + pb.z) / 2 - focus.z) > VISIBLE_RANGE) {
        reseed(w, focus);
        road = city.roads[w.road];
      }
      const a = city.intersections[road.a];
      const b = city.intersections[road.b];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const step = (w.speed * dt) / len;
      w.t += step * w.dir;
      if (w.t > 0.94) {
        w.t = 0.94;
        w.dir = -1;
      } else if (w.t < 0.06) {
        w.t = 0.06;
        w.dir = 1;
      }
      const nx = -dz / len;
      const nz = dx / len;
      // pavement, not the carriageway: the kerb is at width/2, the walk is
      // 1.6 m behind it
      const offset = road.width / 2 + 1.6;
      pos.set(a.x + dx * w.t + nx * offset * w.side, 0.16, a.z + dz * w.t + nz * offset * w.side);
      const away = pos.distanceTo(focus) > VISIBLE_RANGE;
      const bob = Math.sin(w.phase + w.t * len * 2.2) * 0.018;
      pos.y += bob;
      const heading = Math.atan2(dx * w.dir, dz * w.dir);
      quat.setFromAxisAngle(up, heading);
      scale.setScalar(away ? 0 : w.height);
      matrix.compose(pos, quat, scale);
      for (const p of parts) p.setMatrixAt(i, matrix);
    }
    for (const p of parts) p.instanceMatrix.needsUpdate = true;
  };

  return { group, update, count: COUNT };
}
