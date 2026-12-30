// Sidewalk life for the city: walkers that follow the kerb lines of the road
// graph. One instanced mesh, so the whole crowd is a single draw call.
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
}

export interface PedestrianField {
  group: THREE.Group;
  update(dt: number, focus: THREE.Vector3): void;
  readonly count: number;
}

const COUNT = 90;
const VISIBLE_RANGE = 130;
const SHIRTS = [0xdfe7ee, 0xc9d8e4, 0xe8dcc4, 0x9fb3c8, 0xd8c6b4, 0xb9c4b0, 0xe4d3d3];
const SKIN = [0xa9744f, 0x8d5f3e, 0xc08a63, 0x7a4f34];

function figureGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const legs = new THREE.BoxGeometry(0.30, 0.86, 0.24);
  legs.translate(0, 0.43, 0);
  parts.push(legs);
  const torso = new THREE.BoxGeometry(0.38, 0.56, 0.24);
  torso.translate(0, 1.14, 0);
  parts.push(torso);
  const head = new THREE.SphereGeometry(0.115, 10, 8);
  head.translate(0, 1.55, 0);
  parts.push(head);
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? new THREE.BoxGeometry(0.4, 1.7, 0.24);
}

export function createPedestrians(city: City): PedestrianField {
  const group = new THREE.Group();
  const geo = figureGeometry();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, vertexColors: false });
  const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  group.add(mesh);

  const walkers: Walker[] = [];
  const palette = new THREE.Color();
  for (let i = 0; i < COUNT; i++) {
    walkers.push({
      road: Math.floor(Math.random() * city.roads.length),
      t: Math.random(),
      speed: 0.9 + Math.random() * 0.9,
      side: Math.random() < 0.5 ? -1 : 1,
      dir: Math.random() < 0.5 ? -1 : 1,
      phase: Math.random() * Math.PI * 2,
    });
    palette.setHex(i % 5 === 0 ? SKIN[Math.floor(Math.random() * SKIN.length)] : SHIRTS[Math.floor(Math.random() * SHIRTS.length)]);
    mesh.setColorAt(i, palette);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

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
      const offset = road.width / 2 + 2.4;
      pos.set(a.x + dx * w.t + nx * offset * w.side, 0.06, a.z + dz * w.t + nz * offset * w.side);
      const away = pos.distanceTo(focus) > VISIBLE_RANGE;
      const bob = Math.sin(w.phase + w.t * len * 2.2) * 0.02;
      pos.y += bob;
      const heading = Math.atan2(dx * w.dir, dz * w.dir);
      quat.setFromAxisAngle(up, heading);
      scale.setScalar(away ? 0 : 1);
      matrix.compose(pos, quat, scale);
      mesh.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  return { group, update, count: COUNT };
}
