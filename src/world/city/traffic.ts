// Street traffic for milestone 4: three kinds of vehicle (saloon, microbus,
// small truck) that follow the road graph in their own lane. Each kind is one
// instanced mesh, so the whole fleet costs three draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { City } from './generator';

type Kind = 'saloon' | 'microbus' | 'truck';

interface Car {
  road: number;
  t: number;
  speed: number;
  lane: 1 | -1;
  dir: 1 | -1;
  kind: Kind;
  holdFor: number;
}

export interface TrafficField {
  group: THREE.Group;
  update(dt: number, focus: THREE.Vector3, isRed?: (road: import('./generator').Road, dir: 1 | -1) => boolean, player?: { x: number; z: number }): void;
  /** jam report: how many cars have been standing still and for how long */
  stats(): { total: number; moving: number; held: number; longestHold: number; overlaps: number; sameRoad: number; crossRoad: number };
  readonly count: number;
}

const FLEET: Array<{ kind: Kind; count: number; paints: number[] }> = [
  { kind: 'saloon', count: 32, paints: [0x9fb7c9, 0xe6e6e2, 0x8c9a7b, 0xb8b0a4, 0x6f7c8a, 0x8a8f93, 0x2f3a46, 0x7a2f28, 0x2b4a3c, 0xdcdcd6, 0x4a5a66] },
  { kind: 'microbus', count: 16, paints: [0xe8e4dc, 0x2f5d6b, 0xb03a2e, 0xd9cbb2, 0x3f4a52, 0x6f7c8a] },
  { kind: 'truck', count: 10, paints: [0xd8d2c4, 0x3a5a6b, 0x8a4a3c, 0x5a6b4a, 0xbfc6c2] },
];
const RANGE = 150;

function pair(w: number, y: number, z: number, sx: number, sy: number, sz: number): THREE.BufferGeometry {
  const parts = [-1, 1].map((s) => new THREE.BoxGeometry(sx, sy, sz).translate(s * w, y, z));
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? new THREE.BoxGeometry(sx, sy, sz);
}

/** mirrors and door handles: the small dark bits that make a box a car */
function furniture(halfW: number, mirrorY: number, mirrorZ: number, handleY: number, handleZ: number[]): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    parts.push(new THREE.BoxGeometry(0.12, 0.09, 0.05).translate(s * (halfW + 0.09), mirrorY, mirrorZ));
    for (const hz of handleZ) parts.push(new THREE.BoxGeometry(0.04, 0.05, 0.16).translate(s * (halfW + 0.01), handleY, hz));
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? new THREE.BoxGeometry(0.1, 0.05, 0.1);
}

function wheels(halfTrack: number, axleFront: number, axleRear: number, radius: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const x of [-halfTrack, halfTrack]) {
    for (const z of [axleFront, axleRear]) {
      const w = new THREE.CylinderGeometry(radius, radius, 0.22, 10);
      w.rotateZ(Math.PI / 2);
      w.translate(x, radius, z);
      parts.push(w);
    }
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? new THREE.BufferGeometry();
}

function hubcaps(halfTrack: number, axleFront: number, axleRear: number, r: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const x of [-halfTrack, halfTrack]) {
    for (const z of [axleFront, axleRear]) {
      const cap = new THREE.CylinderGeometry(r, r, 0.035, 12);
      cap.rotateZ(Math.PI / 2);
      cap.translate(x, r * 0.9, z);
      parts.push(cap);
    }
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? new THREE.BufferGeometry();
}

function saloon(): THREE.BufferGeometry {
  const paint: THREE.BufferGeometry[] = [];
  // the body sits clear of the axles so the wheels are visible from the side
  const body = new THREE.BoxGeometry(1.70, 0.54, 3.94);
  body.translate(0, 0.76, 0);
  paint.push(body);
  const bonnet = new THREE.BoxGeometry(1.62, 0.22, 1.15);
  bonnet.translate(0, 1.12, 1.34);
  paint.push(bonnet);
  const boot = new THREE.BoxGeometry(1.62, 0.24, 0.95);
  boot.translate(0, 1.13, -1.42);
  paint.push(boot);
  const cabin = new THREE.BoxGeometry(1.50, 0.52, 1.86);
  cabin.translate(0, 1.32, -0.08);
  paint.push(cabin);
  // side glass stands proud of the cabin on both flanks
  const glass = new THREE.BoxGeometry(1.56, 0.42, 1.82);
  glass.translate(0, 1.38, -0.08);
  const darkParts = mergeGeometries(
    [
      new THREE.BoxGeometry(1.66, 0.16, 3.80).translate(0, 0.50, 0),
      // rubbing strip along the doors, which is what reads as a door line
      new THREE.BoxGeometry(1.73, 0.05, 3.10).translate(0, 0.70, 0),
      furniture(0.85, 1.34, 0.72, 0.98, [0.32, -0.52]),
      // grille and bumper: the face of a car is not one flat painted panel
      new THREE.BoxGeometry(1.06, 0.2, 0.05).translate(0, 0.74, 1.99),
      new THREE.CylinderGeometry(0.19, 0.19, 0.05, 12).rotateX(Math.PI / 2).translate(-0.58, 0.92, 1.98),
      new THREE.CylinderGeometry(0.19, 0.19, 0.05, 12).rotateX(Math.PI / 2).translate(0.58, 0.92, 1.98),
      new THREE.BoxGeometry(1.62, 0.14, 0.08).translate(0, 0.56, 1.99),
      new THREE.BoxGeometry(1.5, 0.05, 0.03).translate(0, 0.66, 1.97),
    ],
    false,
  ) ?? new THREE.BoxGeometry(1.66, 0.16, 3.80);
  const wheelGeo = wheels(0.84, -1.30, 1.30, 0.34);
  const caps = hubcaps(0.95, -1.30, 1.30, 0.19);
  const front = mergeGeometries(
    [pair(0.58, 0.92, 2.0, 0.26, 0.13, 0.07)],
    false,
  ) ?? pair(0.58, 0.92, 1.96, 0.34, 0.14, 0.06);
  const rear = mergeGeometries(
    [pair(0.62, 0.96, -1.96, 0.22, 0.11, 0.05), new THREE.BoxGeometry(0.34, 0.10, 0.03).translate(0, 0.74, -1.99)],
    false,
  ) ?? pair(0.62, 0.96, -1.96, 0.22, 0.11, 0.05);
  const paintGeo = mergeGeometries(paint, false);
  paint.forEach((p) => p.dispose());
  return mergeGeometries([paintGeo!, glass, darkParts, wheelGeo, front, rear, caps], true) ?? paintGeo!;
}

function microbus(): THREE.BufferGeometry {
  const paint: THREE.BufferGeometry[] = [];
  const body = new THREE.BoxGeometry(1.94, 1.44, 4.90);
  body.translate(0, 1.18, 0);
  paint.push(body);
  const nose = new THREE.BoxGeometry(1.86, 0.62, 0.55);
  nose.translate(0, 0.84, 2.52);
  paint.push(nose);
  const roof = new THREE.BoxGeometry(1.90, 0.10, 4.70);
  roof.translate(0, 1.95, 0);
  paint.push(roof);
  // one glass geometry, not two: the builder hands the merge seven materials
  // and a separate windscreen made an eighth group with no material at all,
  // which is what painted the microbus flat white
  const glassSide = new THREE.BoxGeometry(1.97, 0.58, 3.60);
  glassSide.translate(0, 1.56, -0.25);
  // window mullions and arches: one long window band and a bare white flank
  // is what made a parked microbus read as a table from the pavement
  const mullions = mergeGeometries(
    [-1.5, -0.4, 0.7].map((z) => new THREE.BoxGeometry(2.0, 0.6, 0.07).translate(0, 1.56, z)),
    false,
  ) ?? new THREE.BoxGeometry(2.0, 0.6, 0.07);
  paint.push(mullions);
  paint.push(new THREE.BoxGeometry(2.0, 0.18, 0.95).translate(0, 0.7, 1.55));
  paint.push(new THREE.BoxGeometry(2.0, 0.18, 0.95).translate(0, 0.7, -1.55));
  // a painted livery stripe down the flank, as every microbus in Cairo has
  paint.push(new THREE.BoxGeometry(1.98, 0.12, 4.6).translate(0, 1.12, -0.1));
  const windscreen = new THREE.BoxGeometry(1.80, 0.62, 0.10);
  windscreen.translate(0, 1.48, 2.42);
  const glass = mergeGeometries([glassSide, windscreen], false) ?? glassSide;
  const darkParts = mergeGeometries(
    [
      new THREE.BoxGeometry(1.92, 0.24, 4.80).translate(0, 0.50, 0),
      new THREE.BoxGeometry(1.97, 0.06, 4.10).translate(0, 0.96, 0),
      furniture(0.97, 1.44, 1.85, 1.06, [0.9, -0.6]),
      new THREE.BoxGeometry(0.012, 0.9, 0.014).translate(-0.975, 1.0, 1.35),
      new THREE.BoxGeometry(0.012, 0.9, 0.014).translate(0.975, 1.0, 1.35),
      new THREE.BoxGeometry(0.012, 0.9, 0.014).translate(-0.975, 1.0, -1.9),
      new THREE.BoxGeometry(0.012, 0.9, 0.014).translate(0.975, 1.0, -1.9),
    ],
    false,
  ) ?? new THREE.BoxGeometry(1.92, 0.24, 4.80);
  const wheelGeo = wheels(0.92, -1.55, 1.55, 0.38);
  const caps = hubcaps(1.04, -1.55, 1.55, 0.21);
  const front = mergeGeometries(
    [pair(0.70, 0.92, 2.79, 0.38, 0.16, 0.06)],
    false,
  ) ?? pair(0.70, 0.92, 2.79, 0.38, 0.16, 0.06);
  const rear = mergeGeometries(
    [pair(0.80, 1.10, -2.44, 0.16, 0.34, 0.05)],
    false,
  ) ?? pair(0.80, 1.10, -2.44, 0.16, 0.34, 0.05);
  const paintGeo = mergeGeometries(paint, false);
  paint.forEach((p) => p.dispose());
  return mergeGeometries([paintGeo!, glass, darkParts, wheelGeo, front, rear, caps], true) ?? paintGeo!;
}

function truck(): THREE.BufferGeometry {
  // A Cairo flatbed: a square cab you can see the driver in, a gap of chassis
  // between cab and bed, and a bed with rails. The modelled glb read as one
  // plain box from the pavement, so the truck is built here where every part
  // is under our control.
  const paint: THREE.BufferGeometry[] = [];
  const chassis = new THREE.BoxGeometry(1.66, 0.20, 5.10);
  chassis.translate(0, 0.62, 0);
  paint.push(chassis);
  // the cab: shorter than the bed, and set forward of it with a real gap
  const cab = new THREE.BoxGeometry(1.86, 1.28, 1.70);
  cab.translate(0, 1.44, 1.66);
  paint.push(cab);
  const cabRoof = new THREE.BoxGeometry(1.90, 0.09, 1.78);
  cabRoof.translate(0, 2.12, 1.66);
  paint.push(cabRoof);
  // the bed: side panels, a tailgate and a floor, so it is not a solid slab
  const bedFloor = new THREE.BoxGeometry(1.94, 0.14, 3.20);
  bedFloor.translate(0, 0.86, -1.10);
  paint.push(bedFloor);
  const bedSide = pair(0.94, 1.16, -1.10, 0.06, 0.58, 3.20);
  paint.push(bedSide);
  // the bed is a slatted side, not a plain slab: five upright ribs a side and a
  // top rail along each side
  for (let r = 0; r < 5; r++) {
    paint.push(pair(0.965, 1.16, -2.35 + r * 0.62, 0.05, 0.56, 0.07));
  }
  paint.push(pair(0.965, 1.45, -1.10, 0.07, 0.08, 3.24));
  const bedFront = new THREE.BoxGeometry(1.94, 0.60, 0.07);
  bedFront.translate(0, 1.16, 0.50);
  paint.push(bedFront);
  const tailgate = new THREE.BoxGeometry(1.94, 0.58, 0.07);
  tailgate.translate(0, 1.16, -2.70);
  paint.push(tailgate);
  // a headboard behind the cab, which is what gives the gap its shadow line
  const headboard = new THREE.BoxGeometry(1.90, 0.92, 0.06);
  headboard.translate(0, 1.40, 0.46);
  paint.push(headboard);
  const bumper = new THREE.BoxGeometry(1.94, 0.22, 0.16);
  bumper.translate(0, 0.74, 2.56);
  paint.push(bumper);

  const glass = mergeGeometries(
    [
      // windscreen, slightly proud of the cab face
      new THREE.BoxGeometry(1.66, 0.54, 0.08).translate(0, 1.74, 2.52),
      // side windows either side of the cab
      new THREE.BoxGeometry(0.05, 0.48, 0.92).translate(-0.94, 1.72, 1.62),
      new THREE.BoxGeometry(0.05, 0.48, 0.92).translate(0.94, 1.72, 1.62),
      // a rear window in the cab back
      new THREE.BoxGeometry(1.10, 0.40, 0.05).translate(0, 1.74, 0.80),
    ],
    false,
  ) ?? new THREE.BoxGeometry(1.66, 0.54, 0.08);

  const darkParts = mergeGeometries(
    [
      // the shadowed gap between cab and bed
      new THREE.BoxGeometry(1.74, 0.96, 0.30).translate(0, 1.30, 0.63),
      // door seams, handles and the grille
      pair(0.94, 1.36, 2.06, 0.03, 1.14, 0.03),
      pair(0.95, 1.42, 1.28, 0.16, 0.05, 0.05),
      new THREE.BoxGeometry(1.30, 0.26, 0.06).translate(0, 1.06, 2.53),
      // panel lines along the bed sides, and the tailgate split
      pair(0.965, 1.02, -1.10, 0.02, 0.04, 3.10),
      new THREE.BoxGeometry(0.03, 0.56, 0.04).translate(0, 1.16, -2.74),
      // mudguards over both axles, so a wheel is not a black disc stuck on
      pair(0.99, 0.84, -1.45, 0.08, 0.16, 1.30),
      pair(0.92, 0.86, 1.65, 0.08, 0.14, 1.24),
    ],
    false,
  ) ?? new THREE.BoxGeometry(1.74, 0.96, 0.30);

  const wheelGeo = wheels(0.86, 1.65, -1.45, 0.40);
  const caps = hubcaps(0.87, 1.65, -1.45, 0.27);
  const front = mergeGeometries([pair(0.66, 0.86, 2.52, 0.30, 0.16, 0.06)], false) ?? pair(0.66, 0.86, 2.52, 0.30, 0.16, 0.06);
  const rear = mergeGeometries([pair(0.80, 1.02, -2.74, 0.16, 0.26, 0.05)], false) ?? pair(0.80, 1.02, -2.74, 0.16, 0.26, 0.05);
  const chrome = mergeGeometries(
    [caps, pair(1.02, 1.86, 1.90, 0.06, 0.34, 0.10), pair(1.01, 1.52, 1.30, 0.10, 0.04, 0.04)],
    false,
  ) ?? caps;
  const paintGeo = mergeGeometries(paint, false);
  paint.forEach((p) => p.dispose());
  return mergeGeometries([paintGeo!, glass, darkParts, wheelGeo, front, rear, chrome], true) ?? paintGeo!;
}

/**
 * Turns a loaded car model into one InstancedMesh per material, so a whole
 * fleet still costs a handful of draw calls. The body material keeps a white
 * base colour and takes the per-instance paint instead; glass, chrome, rubber
 * and lights stay as they are.
 */
export function modelFleet(root: THREE.Object3D, count: number): THREE.InstancedMesh[] {
  root.updateMatrixWorld(true);
  const buckets = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; tint: boolean }>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material;
    if (!mat) return;
    let geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    if (geo.index) geo = geo.toNonIndexed();
    for (const key of Object.keys(geo.attributes)) {
      if (key !== 'position' && key !== 'normal') geo.deleteAttribute(key);
    }
    const bucket = buckets.get(mat.uuid) ?? { mat, geos: [], tint: mat.name === 'car_body' };
    bucket.geos.push(geo);
    buckets.set(mat.uuid, bucket);
  });
  const out: THREE.InstancedMesh[] = [];
  for (const bucket of buckets.values()) {
    const merged = mergeGeometries(bucket.geos, false);
    bucket.geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const mat = bucket.mat.clone();
    if (bucket.tint) {
      const std = mat as THREE.MeshStandardMaterial;
      std.color.setHex(0xffffff);
      std.roughness = 0.42;
      std.metalness = 0.18;
    }
    const inst = new THREE.InstancedMesh(merged, mat, count);
    inst.userData.tint = bucket.tint;
    out.push(inst);
  }
  return out;
}

const BUILDERS: Record<Kind, () => THREE.BufferGeometry> = { saloon, microbus, truck };

export function createTraffic(city: City, models?: Partial<Record<Kind, THREE.Object3D | null>> | null): TrafficField {
  const group = new THREE.Group();
  const total = FLEET.reduce((sum, f) => sum + f.count, 0);
  const cars: Car[] = [];
  const meshes: Array<{ kind: Kind; mesh: THREE.InstancedMesh }> = [];

  const paintMat = new THREE.MeshStandardMaterial({ roughness: 0.48, metalness: 0.22 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x20272c, roughness: 0.25, metalness: 0.1 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.85 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x121314, roughness: 0.95 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xf4f7ff, emissive: 0xd6e4ff, emissiveIntensity: 0.45, roughness: 0.22 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x7a1512, emissive: 0x4a0a08, emissiveIntensity: 0.35, roughness: 0.45 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc9cdd1, roughness: 0.3, metalness: 0.85 });

  for (const spec of FLEET) {
    const parts: THREE.InstancedMesh[] = [];
    const model = models?.[spec.kind] ?? null;
    if (model) {
      parts.push(...modelFleet(model, spec.count));
    } else {
      const boxed = new THREE.InstancedMesh(BUILDERS[spec.kind](), [paintMat, glassMat, darkMat, rubberMat, headMat, tailMat, chromeMat], spec.count);
      boxed.userData.tint = true;
      parts.push(boxed);
    }
    const colour = new THREE.Color();
    for (let i = 0; i < spec.count; i++) {
      cars.push({
        road: Math.floor(Math.random() * city.roads.length),
        t: Math.random(),
        speed: 7 + Math.random() * 6,
        lane: Math.random() < 0.5 ? -1 : 1,
        dir: Math.random() < 0.5 ? -1 : 1,
        kind: spec.kind,
        holdFor: 0,
      });
      colour.setHex(spec.paints[Math.floor(Math.random() * spec.paints.length)]);
      for (const part of parts) {
        if (part.userData.tint) part.setColorAt(i, colour);
      }
    }
    for (const part of parts) {
      part.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      part.castShadow = true;
      part.receiveShadow = true;
      part.frustumCulled = false;
      if (part.instanceColor) part.instanceColor.needsUpdate = true;
      group.add(part);
      meshes.push({ kind: spec.kind, mesh: part });
    }
  }
  void total;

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

  const lastPos: THREE.Vector3[] = cars.map(() => new THREE.Vector3(1e9, 0, 1e9));
  const lastHeading: number[] = cars.map(() => 0);

  const update = (dt: number, focus: THREE.Vector3, isRed?: (road: import('./generator').Road, dir: 1 | -1) => boolean, player?: { x: number; z: number }): void => {
    const local = new Map<Kind, number>();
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
      const redHold = isRed
        ? (c.dir === 1 ? c.t > 0.9 : c.t < 0.1) && isRed(road, c.dir)
        : false;
      // Keep a gap to the car in front in the same lane. World distance alone
      // deadlocks (a queue of cars each blocking the next), so this looks at the
      // road parameter along the same road and direction, and gives up after a
      // long wait so a jam can never be permanent.
      let blocked = false;
      if (c.holdFor < 25) {
        for (let j = 0; j < cars.length; j++) {
          if (j === i) continue;
          const o = cars[j];
          if (o.road !== c.road || o.dir !== c.dir) continue;
          // a 9 m gap in metres, so the stop distance does not shrink on short roads
          const gap = (o.t - c.t) * c.dir * len;
          if (gap > 0 && gap < 9) {
            blocked = true;
            break;
          }
        }
      }
      // Cross-traffic priority is deliberately not attempted yet: yielding to any
      // car near a junction starved the whole grid. Tracked in KNOWN-ISSUES.
      // the player's taxi is an obstacle too: no driving through it
      let playerAhead = false;
      if (player) {
        const here = lastPos[i];
        const heading0 = lastHeading[i];
        const dxp = player.x - here.x;
        const dzp = player.z - here.z;
        const dp = Math.hypot(dxp, dzp);
        if (dp < 9 && dp > 0.001) {
          playerAhead = (dxp * Math.sin(heading0) + dzp * Math.cos(heading0)) / dp > 0.55;
        }
      }
      const holding = redHold || blocked || playerAhead;
      c.holdFor = holding ? c.holdFor + dt : 0;
      c.t += holding ? 0 : ((c.speed * dt) / len) * c.dir;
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
      lastPos[i].copy(pos);
      lastHeading[i] = heading;
      const slot = local.get(c.kind) ?? 0;
      for (const entry of meshes) {
        if (entry.kind === c.kind) entry.mesh.setMatrixAt(slot, matrix);
      }
      local.set(c.kind, slot + 1);
    }
    for (const entry of meshes) entry.mesh.instanceMatrix.needsUpdate = true;
  };

  const stats = () => {
    let held = 0;
    let longest = 0;
    let overlaps = 0;
    let sameRoad = 0;
    let crossRoad = 0;
    for (let i = 0; i < cars.length; i++) {
      if (cars[i].holdFor > 4) held++;
      longest = Math.max(longest, cars[i].holdFor);
      for (let j = i + 1; j < cars.length; j++) {
        if (lastPos[i].distanceTo(lastPos[j]) < 3.2) {
          overlaps++;
          if (cars[i].road === cars[j].road) sameRoad++;
          else crossRoad++;
        }
      }
    }
    return { total: cars.length, moving: cars.length - held, held, longestHold: +longest.toFixed(1), overlaps, sameRoad, crossRoad };
  };

  return { group, update, stats, count: cars.length };
}
