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
  /** a man waiting rather than walking: he holds his spot and faces his own way */
  stand: boolean;
  yaw: number;
  girth: number;
  /** depth on the pavement: walkers were all on one line at the kerb edge */
  jitter: number;
}

export interface PedestrianField {
  group: THREE.Group;
  update(dt: number, focus: THREE.Vector3): void;
  readonly count: number;
}

const COUNT = 140;
const VISIBLE_RANGE = 130;
// shirts only: no tan, cream or brown in here, or a walker reads as a bare
// torso next to his own arms
const SHIRTS = [
  0xf0efe9, 0x8fa7bd, 0x5d7a8c, 0x3f5a6b, 0x2f3a4a, 0x2f6f8a, 0xb04a3c, 0x6b7a5a,
  0x5f8f6a, 0x9fb2c8, 0x44607a, 0x7a3f4a, 0x7a3f6b, 0x37455c, 0x3a5a4a, 0x8d8f92,
];
const SKIN = [0xa9744f, 0x8d5f3e, 0xc08a63, 0x7a4f34, 0xd7a377];
const TROUSERS = [0x2b3440, 0x1c1f24, 0x4a4a3f, 0x37455c, 0x6b6152];
const HAIR = [0x1a1512, 0x241c16, 0x3a2c20, 0x0f0d0b, 0x6b625a, 0x8f887c, 0xb8b0a2];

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

export interface Figure {
  skin: THREE.BufferGeometry;
  shirt: THREE.BufferGeometry;
  /** arms swing opposite the legs, so each is its own geometry */
  armLShirt: THREE.BufferGeometry;
  armRShirt: THREE.BufferGeometry;
  armLSkin: THREE.BufferGeometry;
  armRSkin: THREE.BufferGeometry;
  /** hips and belt: the part that does not swing */
  hips: THREE.BufferGeometry;
  /** thigh and calf per leg, so the knee can bend */
  thighL: THREE.BufferGeometry;
  thighR: THREE.BufferGeometry;
  calfL: THREE.BufferGeometry;
  calfR: THREE.BufferGeometry;
  shoeL: THREE.BufferGeometry;
  shoeR: THREE.BufferGeometry;
  hair: THREE.BufferGeometry;
}

/** A person, feet at y = 0, about 1.74 m tall. */
export function figure(): Figure {
  const cyl = (rt: number, rb: number, h: number, seg: number): THREE.BufferGeometry =>
    new THREE.CylinderGeometry(rt, rb, h, seg);

  const skinParts: THREE.BufferGeometry[] = [
    // a narrow neck under a wider head, with ears, so the head is not a ball
    // balanced on the shoulders
    cyl(0.043, 0.048, 0.13, 8).translate(0, 1.505, 0),
    sphere(0.112, 0, 1.625, 0, 1, 1.13, 0.98),
    box(0.026, 0.062, 0.038, -0.111, 1.618, -0.004),
    box(0.026, 0.062, 0.038, 0.111, 1.618, -0.004),
    box(0.036, 0.05, 0.042, 0, 1.598, 0.104),
  ];
  // the forearm is a flat-sided block, not a plate: 9 cm through, and it hangs
  // with a slight elbow bend even when the walker is standing still
  const elbow = (sx: number): THREE.BufferGeometry[] => {
    const fore = new THREE.BoxGeometry(0.098, 0.31, 0.108);
    fore.translate(0, -0.155, 0);
    fore.rotateX(0.16);
    fore.translate(sx * 0.226, 1.2, 0.014);
    return [fore];
  };
  const forearm = (sx: number): THREE.BufferGeometry[] => [
    ...elbow(sx),
    // a hand with a palm and a curled finger block, a little bigger than the
    // wrist so it reads as a hand and not a peg
    box(0.118, 0.15, 0.082, sx * 0.226, 0.845, 0.062),
    box(0.104, 0.075, 0.062, sx * 0.226, 0.762, 0.075),
  ];
  const shirtParts: THREE.BufferGeometry[] = [
    // chest wider than the waist, and not a slab: a twelve-sided taper with
    // depth, so it is not a board from behind either
    cyl(0.198, 0.15, 0.44, 12).scale(1, 1, 0.82).translate(0, 1.26, 0),
    // the shoulder line is a dome that falls away toward the arms, not a
    // horizontal bar, and it stops short of the neck so the neck reads
    sphere(0.196, 0, 1.45, 0, 1, 0.40, 0.84),
    // deltoid caps where the sleeve meets the body, so there is no gap at the
    // armpit and the slope from neck to arm is continuous
    sphere(0.068, -0.15, 1.428, 0, 1.05, 0.92, 0.92),
    sphere(0.068, 0.15, 1.428, 0, 1.05, 0.92, 0.92),
    // a back panel, so the torso is not hollow when seen from behind
    box(0.29, 0.4, 0.09, 0, 1.28, -0.088),
  ];
  const hipParts: THREE.BufferGeometry[] = [box(0.29, 0.16, 0.2, 0, 0.95, 0)];
  // thigh and calf, so the leg has a knee; each leg is its own geometry and
  // swings about the hip instead of sliding along with the whole body
  const thighParts = (sx: number): THREE.BufferGeometry[] => [
    // trousers are not tubes: a tapered block reads as a thigh in cloth
    box(0.152, 0.43, 0.176, sx * 0.102, 0.725, 0),
    box(0.132, 0.1, 0.152, sx * 0.102, 0.535, 0),
  ];
  const calfParts = (sx: number): THREE.BufferGeometry[] => [
    // the knee joint sits on the bend pivot: a rounded cap as wide as the
    // thigh above it, so the calf reads as the same leg, not a second box
    sphere(0.078, sx * 0.102, 0.52, 0, 1, 0.9, 1),
    box(0.125, 0.42, 0.146, sx * 0.102, 0.31, 0),
    box(0.108, 0.12, 0.126, sx * 0.102, 0.15, 0.005),
  ];
  const hairParts: THREE.BufferGeometry[] = [
    // a cap over the crown and the back of the head, cut above the brow: the
    // old geometry put four small boxes across the face, which read as a black
    // headband from the pavement
    sphere(0.115, 0, 1.688, -0.012, 1.02, 0.62, 1.02),
    box(0.17, 0.05, 0.10, 0, 1.662, -0.058),
    // a face: two eyes, brows over them and a mouth line. Without them the
    // walkers read as dolls at close range
    box(0.03, 0.022, 0.014, -0.041, 1.632, 0.100),
    box(0.03, 0.022, 0.014, 0.041, 1.632, 0.100),
    box(0.042, 0.012, 0.012, -0.041, 1.658, 0.098),
    box(0.042, 0.012, 0.012, 0.041, 1.658, 0.098),
    box(0.054, 0.012, 0.012, 0, 1.566, 0.102),
  ];
  return {
    skin: bucket(skinParts),
    shirt: bucket(shirtParts),
    // the sleeve starts INSIDE the shoulder: a cap sphere on the arm's own
    // geometry fills the armpit even when the arm swings
    armLShirt: bucket([
      sphere(0.072, -0.172, 1.432, 0, 1.0, 0.9, 0.95),
      box(0.108, 0.26, 0.118, -0.198, 1.345, 0),
    ]),
    armRShirt: bucket([
      sphere(0.072, 0.172, 1.432, 0, 1.0, 0.9, 0.95),
      box(0.108, 0.26, 0.118, 0.198, 1.345, 0),
    ]),
    armLSkin: bucket(forearm(-1)),
    armRSkin: bucket(forearm(1)),
    hips: bucket(hipParts),
    thighL: bucket(thighParts(-1)),
    thighR: bucket(thighParts(1)),
    calfL: bucket(calfParts(-1)),
    calfR: bucket(calfParts(1)),
    // an ankle and a sole, so the shoe joins the leg instead of floating
    shoeL: bucket([
      box(0.105, 0.13, 0.11, -0.102, 0.075, 0),
      box(0.115, 0.06, 0.27, -0.102, 0.03, 0.045),
    ]),
    shoeR: bucket([
      box(0.105, 0.13, 0.11, 0.102, 0.075, 0),
      box(0.115, 0.06, 0.27, 0.102, 0.03, 0.045),
    ]),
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
    inst.castShadow = false;
    inst.frustumCulled = false;
    group.add(inst);
    return inst;
  };
  const skinMesh = make(fig.skin, 0.85);
  const shirtMesh = make(fig.shirt);
  const armLShirtMesh = make(fig.armLShirt);
  const armRShirtMesh = make(fig.armRShirt);
  const armLSkinMesh = make(fig.armLSkin, 0.85);
  const armRSkinMesh = make(fig.armRSkin, 0.85);
  const hipMesh = make(fig.hips);
  const thighLMesh = make(fig.thighL);
  const thighRMesh = make(fig.thighR);
  const calfLMesh = make(fig.calfL);
  const calfRMesh = make(fig.calfR);
  const shoeLMesh = make(fig.shoeL, 0.6);
  const shoeRMesh = make(fig.shoeR, 0.6);
  const hairMesh = make(fig.hair, 0.8);
  const parts = [skinMesh, shirtMesh, armLShirtMesh, armRShirtMesh, armLSkinMesh, armRSkinMesh, hipMesh, thighLMesh, thighRMesh, calfLMesh, calfRMesh, shoeLMesh, shoeRMesh, hairMesh];

  const walkers: Walker[] = [];
  const c = new THREE.Color();
  const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
  // the first frame matters: put most of the crowd on streets around the spawn,
  // otherwise the opening view is an empty pavement until walkers drift in
  const nearSpawn: number[] = [];
  city.roads.forEach((r, idx) => {
    const a = city.intersections[r.a];
    const b = city.intersections[r.b];
    const d = Math.hypot((a.x + b.x) / 2 - city.spawn.x, (a.z + b.z) / 2 - city.spawn.z);
    if (d < 160) nearSpawn.push(idx);
  });
  // The pavement right around the player gets its own little crowd: people
  // waiting, walking, standing by the kerb. Without this the first frame can
  // show a street with nobody in it, because a random t along a 150 m road
  // almost never lands inside the view.
  let homeRoad = -1;
  let homeBest = Infinity;
  city.roads.forEach((r, idx) => {
    const a = city.intersections[r.a];
    const b = city.intersections[r.b];
    const d = Math.hypot((a.x + b.x) / 2 - city.spawn.x, (a.z + b.z) / 2 - city.spawn.z);
    if (d < homeBest) {
      homeBest = d;
      homeRoad = idx;
    }
  });
  for (let i = 0; i < COUNT; i++) {
    const useNear = nearSpawn.length > 0 && Math.random() < 0.75;
    const crowd = i < 34 && homeRoad >= 0;
    walkers.push({
      road: crowd ? homeRoad : useNear ? pick(nearSpawn) : Math.floor(Math.random() * city.roads.length),
      t: crowd ? 0.34 + Math.random() * 0.32 : Math.random(),
      speed: 0.75 + Math.random() * 1.35,
      side: Math.random() < 0.5 ? -1 : 1,
      dir: Math.random() < 0.5 ? -1 : 1,
      phase: Math.random() * Math.PI * 2,
      height: 0.86 + Math.random() * 0.28,
      stand: Math.random() < 0.3,
      yaw: (Math.random() - 0.5) * (Math.random() < 0.35 ? 2.4 : 0.7),
      girth: 0.82 + Math.random() * 0.42,
      jitter: (Math.random() - 0.5) * 1.15,
    });
    const shirtCol = pick(SHIRTS);
    // the skin has to read against the shirt: with a pale shirt, pick the
    // darkest skins, and with a dark shirt the lighter ones
    const lum = (hex: number): number =>
      (0.2126 * ((hex >> 16) & 255) + 0.7152 * ((hex >> 8) & 255) + 0.0722 * (hex & 255)) / 255;
    const shirtLum = lum(shirtCol);
    const skinPool = shirtLum > 0.55 ? SKIN.slice(0, 3) : SKIN.slice(2);
    const skinCol = pick(skinPool);
    skinMesh.setColorAt(i, c.setHex(skinCol));
    armLSkinMesh.setColorAt(i, c.setHex(skinCol));
    armRSkinMesh.setColorAt(i, c.setHex(skinCol));
    shirtMesh.setColorAt(i, c.setHex(shirtCol));
    armLShirtMesh.setColorAt(i, c.setHex(shirtCol));
    armRShirtMesh.setColorAt(i, c.setHex(shirtCol));
    const trouser = pick(TROUSERS);
    hipMesh.setColorAt(i, c.setHex(trouser));
    thighLMesh.setColorAt(i, c.setHex(trouser));
    thighRMesh.setColorAt(i, c.setHex(trouser));
    calfLMesh.setColorAt(i, c.setHex(trouser));
    calfRMesh.setColorAt(i, c.setHex(trouser));
    const shoe = pick([0x1a1a1a, 0x2a2118, 0x3a3a3a]);
    shoeLMesh.setColorAt(i, c.setHex(shoe));
    shoeRMesh.setColorAt(i, c.setHex(shoe));
    hairMesh.setColorAt(i, c.setHex(pick(HAIR)));
  }
  for (const p of parts) {
    if (p.instanceColor) p.instanceColor.needsUpdate = true;
  }

  const matrix = new THREE.Matrix4();
  const legMatrix = new THREE.Matrix4();
  const pivotA = new THREE.Matrix4();
  const pivotB = new THREE.Matrix4();
  const swing = new THREE.Matrix4();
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
      w.t = 0.2 + Math.random() * 0.6;
    }
  };

  // Nobody walks through anybody: each walker claims a slot on its pavement
  // and a walker who would come within 1.6 m of an already-placed one holds
  // where he is instead of stepping into him.
  const occupancy = new Map<number, Array<{ t: number; side: number }>>();

  const update = (dt: number, focus: THREE.Vector3): void => {
    occupancy.clear();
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
      const step = w.stand ? 0 : (w.speed * dt) / len;
      const prevT = w.t;
      w.t += step * w.dir;
      const slot = occupancy.get(w.road) ?? [];
      const minGap = 2.0 / len;
      let blocked = false;
      for (const other of slot) {
        if (other.side === w.side && Math.abs(other.t - w.t) < minGap) {
          blocked = true;
          break;
        }
      }
      if (blocked) w.t = prevT;
      else slot.push({ t: w.t, side: w.side });
      occupancy.set(w.road, slot);
      // keep off the junction: a pavement walker who reaches t = 0.06 on a
      // 150 m road is standing in the middle of the crossing
      const edge = Math.min(0.4, 15 / len);
      if (w.t > 1 - edge) {
        w.t = 1 - edge;
        w.dir = -1;
      } else if (w.t < edge) {
        w.t = edge;
        w.dir = 1;
      }
      const nx = -dz / len;
      const nz = dx / len;
      // pavement, not the carriageway: the kerb is at width/2, the walk is
      // 1.6 m behind it
      // pavement centre, clear of the kerb where cars park
      // a walker belongs on the pavement: the kerb plus a body's width, never
      // inside the lane where the taxis are
      // depth across the pavement, so the crowd is not one line along the
      // kerb: 1.15 m of spread either side of the walking line, and a body's
      // width of clearance from the kerb itself
      const offset = road.width / 2 + 1.85 + (w.girth - 1.0) * 0.9 + w.jitter;
      pos.set(a.x + dx * w.t + nx * offset * w.side, 0.16, a.z + dz * w.t + nz * offset * w.side);
      const away = pos.distanceTo(focus) > VISIBLE_RANGE;
      const bob = w.stand ? 0 : Math.sin(w.phase + w.t * len * 2.2) * 0.018;
      pos.y += bob;
      const heading = Math.atan2(dx * w.dir, dz * w.dir) + w.yaw;
      quat.setFromAxisAngle(up, heading);
      if (away) scale.setScalar(0);
      else scale.set(w.height * w.girth, w.height, w.height);
      matrix.compose(pos, quat, scale);
      skinMesh.setMatrixAt(i, matrix);
      shirtMesh.setMatrixAt(i, matrix);
      hipMesh.setMatrixAt(i, matrix);
      hairMesh.setMatrixAt(i, matrix);
      // arms swing from the shoulder, opposite the leg on the same side
      const armGait = w.stand ? 0 : Math.sin(w.phase + w.t * len * 2.2) * 0.3;
      const armSets: Array<[THREE.InstancedMesh, number, number]> = [
        [armLShirtMesh, 1.49, armGait],
        [armLSkinMesh, 1.49, armGait],
        [armRShirtMesh, 1.49, -armGait],
        [armRSkinMesh, 1.49, -armGait],
      ];
      for (const [mesh, pivotY, ang] of armSets) {
        swing.makeRotationX(ang);
        pivotA.makeTranslation(0, pivotY, 0);
        pivotB.makeTranslation(0, -pivotY, 0);
        legMatrix.copy(matrix).multiply(pivotA).multiply(swing).multiply(pivotB);
        mesh.setMatrixAt(i, legMatrix);
      }
      // the step: each leg swings about the hip, the foot follows its leg, and
      // a walker standing still keeps both feet planted
      const gait = w.stand ? 0 : Math.sin(w.phase + w.t * len * 2.2) * 0.34;
      const lift = 0.9;
      // hip swing for thigh and shoe, and a knee that bends on the back swing
      const legSet: Array<[THREE.InstancedMesh, number, number, boolean]> = [
        [thighLMesh, 1, gait, false],
        [thighRMesh, -1, gait, false],
        [shoeLMesh, 1, gait, false],
        [shoeRMesh, -1, gait, false],
        [calfLMesh, 1, gait, true],
        [calfRMesh, -1, gait, true],
      ];
      const knee = 0.52;
      for (const [mesh, side, g, bent] of legSet) {
        swing.makeRotationX(g * side);
        pivotA.makeTranslation(0, lift, 0);
        pivotB.makeTranslation(0, -lift, 0);
        legMatrix.copy(matrix).multiply(pivotA).multiply(swing).multiply(pivotB);
        if (bent) {
          // the calf folds back as the leg swings forward
          const bend = Math.max(0, -g * side) * 0.9;
          swing.makeRotationX(bend);
          pivotA.makeTranslation(0, knee, 0);
          pivotB.makeTranslation(0, -knee, 0);
          legMatrix.multiply(pivotA).multiply(swing).multiply(pivotB);
        }
        mesh.setMatrixAt(i, legMatrix);
      }
    }
    for (const p of parts) p.instanceMatrix.needsUpdate = true;
  };

  return { group, update, count: COUNT };
}
