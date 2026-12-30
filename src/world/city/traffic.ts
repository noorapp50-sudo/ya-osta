// Street traffic for milestone 4: cars that follow the road graph in their own
// lane. One instanced mesh for the whole fleet, so the city pays one draw call.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { City } from './generator';

interface Car {
  road: number;
  t: number;
  speed: number;
  lane: 1 | -1;
  dir: 1 | -1;
}

export interface TrafficField {
  group: THREE.Group;
  update(dt: number, focus: THREE.Vector3): void;
  readonly count: number;
}

const COUNT = 26;
const RANGE = 150;
const PAINTS = [0x9fb7c9, 0xd8d2c4, 0x8c9a7b, 0xb8b0a4, 0x6f7c8a, 0xc9a98f, 0x2f3a46];

function carGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const body = new THREE.BoxGeometry(1.70, 0.56, 3.90);
  body.translate(0, 0.60, 0);
  parts.push(body);
  const cabin = new THREE.BoxGeometry(1.46, 0.52, 1.85);
  cabin.translate(0, 1.10, -0.10);
  parts.push(cabin);
  // glazing band, so the car reads as a car and not a concrete block
  const glass = new THREE.BoxGeometry(1.50, 0.34, 1.80);
  glass.translate(0, 1.14, -0.10);
  parts.push(glass);
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());

  const geo = merged ?? new THREE.BoxGeometry(1.7, 1.4, 4);
  // wheels, merged into the same geometry with a second material group
  const wheels: THREE.BufferGeometry[] = [];
  for (const x of [-0.82, 0.82]) {
    for (const z of [-1.32, 1.30]) {
      const w = new THREE.CylinderGeometry(0.33, 0.33, 0.20, 10);
      w.rotateZ(Math.PI / 2);
      w.translate(x, 0.33, z);
      wheels.push(w);
    }
  }
  const wheelGeo = mergeGeometries(wheels, false);
  wheels.forEach((w) => w.dispose());
  if (!wheelGeo) return geo;
  const combined = mergeGeometries([geo, wheelGeo], true);
  geo.dispose();
  wheelGeo.dispose();
  return combined ?? geo;
}

export function createTraffic(city: City): TrafficField {
  const group = new THREE.Group();
  const mesh = new THREE.InstancedMesh(
    carGeometry(),
    [
      new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.2 }),
      new THREE.MeshStandardMaterial({ color: 0x1b1f22, roughness: 0.9 }),
    ],
    COUNT,
  );
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  group.add(mesh);

  const cars: Car[] = [];
  const colour = new THREE.Color();
  for (let i = 0; i < COUNT; i++) {
    cars.push({
      road: Math.floor(Math.random() * city.roads.length),
      t: Math.random(),
      speed: 7 + Math.random() * 6,
      lane: Math.random() < 0.5 ? -1 : 1,
      dir: Math.random() < 0.5 ? -1 : 1,
    });
    colour.setHex(PAINTS[Math.floor(Math.random() * PAINTS.length)]);
    mesh.setColorAt(i, colour);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  const reseed = (c: Car, focus: THREE.Vector3): void => {
    let best = -1;
    let bestDist = Infinity;
    for (let attempt = 0; attempt < 40; attempt++) {
      const idx = Math.floor(Math.random() * city.roads.length);
      const r = city.roads[idx];
      const a = city.intersections[r.a];
      const b = city.intersections[r.b];
      const d = Math.hypot((a.x + b.x) / 2 - focus.x, (a.z + b.z) / 2 - focus.z);
      if (d < bestDist) {
        bestDist = d;
        best = idx;
        if (d < 70) break;
      }
    }
    if (best >= 0) {
      c.road = best;
      c.t = 0.1 + Math.random() * 0.8;
    }
  };

  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);

  const update = (dt: number, focus: THREE.Vector3): void => {
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      let road = city.roads[c.road];
      let a = city.intersections[road.a];
      let b = city.intersections[road.b];
      if (Math.hypot((a.x + b.x) / 2 - focus.x, (a.z + b.z) / 2 - focus.z) > RANGE) {
        reseed(c, focus);
        road = city.roads[c.road];
        a = city.intersections[road.a];
        b = city.intersections[road.b];
      }
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      c.t += ((c.speed * dt) / len) * c.dir;
      if (c.t > 0.97) {
        c.t = 0.97;
        c.dir = -1;
      } else if (c.t < 0.03) {
        c.t = 0.03;
        c.dir = 1;
      }
      const nx = -dz / len;
      const nz = dx / len;
      const offset = road.width * 0.22 * c.lane;
      pos.set(a.x + dx * c.t + nx * offset, 0, a.z + dz * c.t + nz * offset);
      const heading = Math.atan2(dx * c.dir, dz * c.dir);
      quat.setFromAxisAngle(up, heading);
      matrix.compose(pos, quat, scale);
      mesh.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  return { group, update, count: COUNT };
}
