// Turns the generated city data into meshes and colliders.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import RAPIER from '@dimforge/rapier3d-compat';
import type { City } from './generator';
import { asphaltTexture, awningValanceTexture, kerbTexture, pavingTexture, sandTexture, shopSignTexture, shutterTexture, windowTexture } from '../textures';

// Egyptian rear plates: white field, dark border, two rows of digits either
// side of a small centre band. Drawn once and shared by every parked car.
function plateTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 40;
  const g = c.getContext('2d');
  if (!g) return new THREE.Texture();
  g.fillStyle = '#f2f1ec';
  g.fillRect(0, 0, 128, 40);
  g.strokeStyle = '#2b2b2b';
  g.lineWidth = 3;
  g.strokeRect(1.5, 1.5, 125, 37);
  g.fillStyle = '#20303f';
  g.fillRect(58, 2, 12, 36);
  g.fillStyle = '#1a1a1a';
  g.font = 'bold 22px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const digits = ['٤٢٨٦', '٧١٣٩', '٥٥٠٢', '٩٣٤٧'];
  g.fillText(digits[0], 30, 21);
  g.fillText(digits[1], 96, 21);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

// Egyptian street plaster: cream paint over render, with the bottom metre
// scuffed dark by traffic and damp, patchy repaints, and rust streaks running
// down from the roof. One flat colour per wall is what made the side walls
// read as cardboard.
function plasterTexture(): THREE.Texture {
  const w = 128;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) return new THREE.Texture();
  g.fillStyle = '#cfc2a6';
  g.fillRect(0, 0, w, h);
  // patchy repaint: lighter and darker rectangles, as if done by hand
  for (let i = 0; i < 26; i++) {
    const tone = Math.random() < 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${tone},${tone - 10},${tone - 30},${0.03 + Math.random() * 0.06})`;
    g.fillRect(Math.random() * w, Math.random() * h * 0.9, 10 + Math.random() * 40, 8 + Math.random() * 30);
  }
  // rust and damp streaks from the top
  for (let i = 0; i < 14; i++) {
    const x = Math.random() * w;
    g.fillStyle = `rgba(90,70,50,${0.05 + Math.random() * 0.09})`;
    g.fillRect(x, 0, 1 + Math.random() * 3, h * (0.2 + Math.random() * 0.5));
  }
  // the dirty band along the bottom
  const grad = g.createLinearGradient(0, h, 0, h * 0.62);
  grad.addColorStop(0, 'rgba(42,36,30,0.72)');
  grad.addColorStop(0.5, 'rgba(60,52,42,0.22)');
  grad.addColorStop(1, 'rgba(60,52,42,0)');
  g.fillStyle = grad;
  g.fillRect(0, h * 0.55, w, h * 0.45);
  // splash marks where water runs off
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(40,34,28,${0.04 + Math.random() * 0.1})`;
    const r = 1 + Math.random() * 3;
    g.beginPath();
    g.arc(Math.random() * w, h * (0.75 + Math.random() * 0.24), r, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function facadeTexture(windows: number, floors: number, base: string, lit: string): { texture: THREE.Texture; emissive: THREE.Texture } {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');
  // the night mask: black except the windows that are actually lit, so the
  // block glows room by room instead of the whole wall turning amber
  const ec = document.createElement('canvas');
  ec.width = size;
  ec.height = size;
  const ectx = ec.getContext('2d');
  if (!ectx) throw new Error('2D context unavailable');
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  // plaster wall with vertical weathering streaks
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * size;
    ctx.fillStyle = `rgba(0,0,0,${0.015 + Math.random() * 0.04})`;
    ctx.fillRect(x, Math.random() * size * 0.4, 1 + Math.random() * 2, size * (0.3 + Math.random() * 0.7));
  }

  const cw = size / windows;
  const ch = size / floors;

  for (let f = 0; f < floors; f++) {
    // floor slab line: dark enough to survive the mip chain, so a building
    // 200 m away still reads as floors instead of a cream slab
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(0, f * ch, size, 3);
    for (let i = 0; i < windows; i++) {
      // no two openings are exactly the same: a hand-built block has windows a
      // few centimetres off, some wider, some lower, and the odd blank patch
      if (Math.random() < 0.06) continue;
      const jx = (Math.random() - 0.5) * cw * 0.09;
      const jy = (Math.random() - 0.5) * ch * 0.08;
      const x = i * cw + cw * 0.16 + jx;
      const y = f * ch + ch * 0.18 + jy;
      const w = cw * (0.6 + Math.random() * 0.16);
      const h = ch * (0.5 + Math.random() * 0.16);

      // reveal / frame, with a dark outline that holds up at distance
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
      ctx.fillStyle = '#c9c3b4';
      ctx.fillRect(x - 1, y - 1, w + 2, h + 2);

      // glass: vertical gradient with a sky reflection at the top
      const grad = ctx.createLinearGradient(x, y, x, y + h);
      // roughly a third of the windows are lit at night, in different warmth
      const nightRoll = Math.random();
      if (nightRoll < 0.36) {
        // a block of flats at night is not one colour: a cold white kitchen,
        // a warm bulb, a telly glowing blue, and rooms where the light is
        // already off behind a half-drawn curtain
        const lamps = ['#ffe9c4', '#ffd489', '#ffb266', '#fff4dd', '#9fc4e8'];
        ectx.globalAlpha = 0.28 + Math.random() * 0.72;
        ectx.fillStyle = lamps[Math.floor(Math.random() * lamps.length)];
        const partial = Math.random();
        if (partial < 0.22) ectx.fillRect(x, y, w * 0.5, h);
        else if (partial < 0.34) ectx.fillRect(x, y + h * 0.45, w, h * 0.55);
        else ectx.fillRect(x, y, w, h);
        ectx.globalAlpha = 1;
      }
      const isLit = Math.random() < 0.16;
      if (isLit) {
        grad.addColorStop(0, lit);
        grad.addColorStop(1, '#c9a44e');
      } else {
        grad.addColorStop(0, '#4d5b63');
        grad.addColorStop(0.45, '#2b353b');
        grad.addColorStop(1, '#1c2429');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      // not every window in a block of flats is the same window: some have a
      // curtain half drawn, some are behind a closed wooden shutter, some have
      // no mullion at all. Without this the whole facade reads as one grid.
      const roll = Math.random();
      if (roll < 0.26) {
        const curtains = ['#c9bda2', '#8f9f88', '#a8988c', '#b4b8bd', '#9c8f7a', '#7f8f9c'];
        ctx.fillStyle = curtains[Math.floor(Math.random() * curtains.length)];
        const drop = 0.45 + Math.random() * 0.55;
        ctx.globalAlpha = 0.86;
        ctx.fillRect(x, y, w, h * drop);
        ctx.globalAlpha = 1;
        // the gap where the two curtains part
        if (Math.random() < 0.6) {
          ctx.fillStyle = 'rgba(20,26,30,0.75)';
          ctx.fillRect(x + w * 0.42, y, w * 0.16, h * drop);
        }
      } else if (roll < 0.36) {
        ctx.fillStyle = '#6d5636';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        for (let k = 0; k < 9; k++) ctx.fillRect(x, y + (h / 9) * k, w, 1.4);
      } else if (roll < 0.52) {
        // a dark room with the telly or a lamp on
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,196,120,0.35)' : 'rgba(120,150,190,0.28)';
        ctx.fillRect(x + w * 0.12, y + h * 0.2, w * 0.5, h * 0.6);
      }

      // mullion and sill shadow
      if (Math.random() < 0.62) {
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(x + w / 2 - 1, y, 2, h);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(x - 2, y + h + 1, w + 4, 3);

      // occasional shutters or AC unit
      if (Math.random() < 0.18) {
        ctx.fillStyle = '#9aa0a3';
        ctx.fillRect(x + w * 0.15, y + h + 4, w * 0.5, h * 0.22);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const em = new THREE.CanvasTexture(ec);
  em.wrapS = em.wrapT = THREE.RepeatWrapping;
  em.colorSpace = THREE.SRGBColorSpace;
  em.anisotropy = 4;
  return { texture: tex, emissive: em };
}

export interface DetailMesh {
  mesh: THREE.Object3D;
  x: number;
  z: number;
  dist: number;
}

export interface CityVisual {
  group: THREE.Group;
  colliders: RAPIER.Collider[];
  triangleCount: number;
  /** meshes that only matter close up: switched off by distance each frame */
  detail: DetailMesh[];
  /** One instanced mesh per building style, so an imported model can replace a style. */
  styleMeshes: Record<number, THREE.InstancedMesh>;
}

export function buildCity(city: City, world: RAPIER.World): CityVisual {
  const group = new THREE.Group();
  const colliders: RAPIER.Collider[] = [];
  const detail: DetailMesh[] = [];

  // ---- ground and sea ---------------------------------------------------
  const ground = new THREE.Mesh(
    // the sand runs far past the fog range: its edge was visible as a hard
    // horizon line above the rooftops
    new THREE.PlaneGeometry(city.size + 7000, city.size + 7000),
    new THREE.MeshStandardMaterial({
      map: sandTexture(90),
      color: 0xbda37a,
      roughness: 0.95,
      // the sand is only a backdrop outside the paved square: push it back in
      // depth, otherwise it wins the depth test against the paving at distance
      // and the city reads as a desert with roads laid on it
      polygonOffset: true,
      polygonOffsetFactor: 4,
      polygonOffsetUnits: 8,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.12;
  ground.receiveShadow = true;
  group.add(ground);

  // ---- paved ground: one tiled plane under the whole city -----------------
  // The roads sit on top of it, so the paving shows exactly where asphalt does
  // not: block interiors, junction corners and the strip behind the kerb. One
  // plane instead of per-block quads means no overlaps and no corner gaps.
  const pavingTex = pavingTexture();
  pavingTex.wrapS = THREE.RepeatWrapping;
  pavingTex.wrapT = THREE.RepeatWrapping;
  const tiles = city.size / 2;
  pavingTex.repeat.set(tiles, tiles);
  const paving = new THREE.Mesh(
    new THREE.PlaneGeometry(city.size, city.size),
    new THREE.MeshStandardMaterial({ map: pavingTex, color: 0x9d9a92, roughness: 0.94 }),
  );
  paving.rotation.x = -Math.PI / 2;
  paving.position.y = 0.004;
  paving.receiveShadow = true;
  group.add(paving);

  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(700, city.size + 900),
    new THREE.MeshStandardMaterial({ color: 0x2f7186, roughness: 0.12, metalness: 0.55 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(-city.size / 2 - 430, -0.25, 0);
  group.add(sea);

  const groundBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  colliders.push(
    world.createCollider(RAPIER.ColliderDesc.cuboid(4000, 0.5, 4000).setTranslation(0, -0.5, 0).setFriction(1.0), groundBody),
  );

  // ---- roads ------------------------------------------------------------
  const roadMat = new THREE.MeshStandardMaterial({ map: asphaltTexture(4), color: 0x8e8e8e, roughness: 0.85 });
  const roadGeo = new THREE.PlaneGeometry(1, 1);
  const roadInstances = new THREE.InstancedMesh(roadGeo, roadMat, city.roads.length);
  roadInstances.receiveShadow = true;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();

  // ---- parked cars along the kerb ---------------------------------------
  // An empty street is the fastest way to make a city look dead: these are
  // static bodies in the parking lane, so every street has a few cars in it
  // whether or not traffic happens to be passing.
  const parkSpots: { x: number; z: number; ry: number; tint: number }[] = [];
  const parkPaints = [0x9fb7c9, 0xe6e6e2, 0x8c9a7b, 0xb8b0a4, 0x6f7c8a, 0x8a8f93, 0x2f3a46, 0xdcdcd6, 0x7a2f28, 0x4a5a66];
  city.roads.forEach((road) => {
    const a = city.intersections[road.a];
    const b = city.intersections[road.b];
    const horizontal = Math.abs(a.z - b.z) < 0.01;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const midX = (a.x + b.x) / 2;
    const midZ = (a.z + b.z) / 2;
    const off = road.width / 2 - 1.02;
    for (const side of [-1, 1]) {
      let t = -length / 2 + 9 + Math.random() * 8;
      while (t < length / 2 - 9) {
        if (Math.random() < 0.17) {
          parkSpots.push({
            x: midX + (horizontal ? t : side * off),
            z: midZ + (horizontal ? side * off : t),
            ry: (horizontal ? Math.PI / 2 : 0) + (Math.random() < 0.5 ? 0 : Math.PI),
            tint: Math.floor(Math.random() * parkPaints.length),
          });
        }
        t += 9 + Math.random() * 26;
      }
    }
  });
  if (parkSpots.length) {
    // Kerbside cars are the heaviest single prop in the city, so they are built
    // per cell: a handful of instanced meshes per cell, switched off by distance.
    // 1844 cars then cost nothing 200 m away instead of being drawn everywhere.
    // body, roof, and a glass band between them. A painted box with a painted
    // box on top is a table from any angle above the belt line, which is
    // exactly what a kerbside car looked like.
    // A kerbside car at these proportions: 4.2 m long, 1.47 m to the roof,
    // wheels tucked inside the arches, a bonnet and a boot at the same height
    // as the waist line. A taller, wider box reads as furniture.
    const bodyGeo = mergeGeometries(
      [
        new THREE.BoxGeometry(1.76, 0.44, 4.2).translate(0, 0.72, 0),
        new THREE.BoxGeometry(1.7, 0.1, 3.9).translate(0, 0.47, 0),
        new THREE.BoxGeometry(1.7, 0.1, 1.08).rotateX(0.05).translate(0, 0.99, 1.5),
        new THREE.BoxGeometry(1.7, 0.11, 0.88).translate(0, 0.99, -1.64),
        new THREE.BoxGeometry(1.64, 0.09, 1.78).translate(0, 1.43, -0.05),
        // a crown and drip rails: a flat dark top is a table top
        new THREE.BoxGeometry(1.4, 0.05, 1.5).translate(0, 1.48, -0.05),
        new THREE.BoxGeometry(0.06, 0.05, 1.8).translate(-0.81, 1.4, -0.05),
        new THREE.BoxGeometry(0.06, 0.05, 1.8).translate(0.81, 1.4, -0.05),
        new THREE.BoxGeometry(1.6, 0.06, 0.34).rotateX(-0.62).translate(0, 1.24, 0.9),
        new THREE.BoxGeometry(1.6, 0.06, 0.3).rotateX(0.66).translate(0, 1.24, -0.98),
        // B-pillar, so the glass is two windows and not one dark band
        new THREE.BoxGeometry(1.6, 0.4, 0.07).translate(0, 1.18, -0.1),
        // arches: each covers about half the wheel, as a real wing does
        new THREE.BoxGeometry(1.8, 0.18, 0.92).translate(0, 0.58, 1.32),
        new THREE.BoxGeometry(1.8, 0.18, 0.92).translate(0, 0.58, -1.32),
      ],
      false,
    ) ?? new THREE.BoxGeometry(1.7, 0.5, 4.2);
    const parkGlassGeo = mergeGeometries(
      [
        new THREE.BoxGeometry(1.62, 0.4, 1.9).translate(0, 1.18, -0.05),
      ],
      false,
    ) ?? new THREE.BoxGeometry(1.58, 0.4, 1.8);
    const darkGeo = mergeGeometries(
      [
        new THREE.CylinderGeometry(0.3, 0.3, 0.2, 14).rotateZ(Math.PI / 2).translate(-0.78, 0.3, -1.32),
        new THREE.CylinderGeometry(0.3, 0.3, 0.2, 14).rotateZ(Math.PI / 2).translate(0.78, 0.3, -1.32),
        new THREE.CylinderGeometry(0.3, 0.3, 0.2, 14).rotateZ(Math.PI / 2).translate(-0.78, 0.3, 1.32),
        new THREE.CylinderGeometry(0.3, 0.3, 0.2, 14).rotateZ(Math.PI / 2).translate(0.78, 0.3, 1.32),
        // shut lines down the flanks: what makes a box read as doors
        new THREE.BoxGeometry(0.012, 0.4, 0.014).translate(-0.883, 0.74, 0.52),
        new THREE.BoxGeometry(0.012, 0.4, 0.014).translate(0.883, 0.74, 0.52),
        new THREE.BoxGeometry(0.012, 0.4, 0.014).translate(-0.883, 0.74, -0.62),
        new THREE.BoxGeometry(0.012, 0.4, 0.014).translate(0.883, 0.74, -0.62),
        // rubbing strip, mirrors, door handles, bumper and grille
        new THREE.BoxGeometry(1.79, 0.05, 3.3).translate(0, 0.68, 0),
        new THREE.BoxGeometry(0.12, 0.08, 0.05).translate(-0.92, 1.12, 0.78),
        new THREE.BoxGeometry(0.12, 0.08, 0.05).translate(0.92, 1.12, 0.78),
        new THREE.BoxGeometry(0.04, 0.05, 0.16).translate(-0.86, 0.84, 0.3),
        new THREE.BoxGeometry(0.04, 0.05, 0.16).translate(0.86, 0.84, 0.3),
        new THREE.BoxGeometry(0.04, 0.05, 0.16).translate(-0.86, 0.84, -0.55),
        new THREE.BoxGeometry(0.04, 0.05, 0.16).translate(0.86, 0.84, -0.55),
        new THREE.BoxGeometry(1.7, 0.12, 0.1).translate(0, 0.55, -2.07),
        new THREE.BoxGeometry(1.0, 0.16, 0.05).translate(0, 0.8, 2.08),
        new THREE.BoxGeometry(1.66, 0.12, 0.09).translate(0, 0.55, 2.06),
      ],
      false,
    ) ?? new THREE.BoxGeometry(1.7, 0.3, 2.2);
    const parkFrontGeo = mergeGeometries(
      [
        new THREE.BoxGeometry(0.4, 0.18, 0.05).translate(-0.6, 0.82, 2.1),
        new THREE.BoxGeometry(0.4, 0.18, 0.05).translate(0.6, 0.82, 2.1),
        new THREE.BoxGeometry(0.34, 0.12, 0.1).translate(-0.6, 0.82, 2.12),
        new THREE.BoxGeometry(0.34, 0.12, 0.1).translate(0.6, 0.82, 2.12),
      ],
      false,
    ) ?? new THREE.BoxGeometry(1.5, 0.14, 0.05);
    const parkRearGeo = mergeGeometries(
      [
        new THREE.BoxGeometry(0.34, 0.2, 0.05).translate(-0.62, 0.84, -2.11),
        new THREE.BoxGeometry(0.34, 0.2, 0.05).translate(0.62, 0.84, -2.11),
        new THREE.BoxGeometry(0.28, 0.14, 0.1).translate(-0.62, 0.84, -2.13),
        new THREE.BoxGeometry(0.28, 0.14, 0.1).translate(0.62, 0.84, -2.13),
      ],
      false,
    ) ?? new THREE.BoxGeometry(1.4, 0.16, 0.05);
    const parkCapsGeo = mergeGeometries(
      [
        new THREE.CylinderGeometry(0.17, 0.17, 0.035, 8).rotateZ(Math.PI / 2).translate(-0.89, 0.3, -1.32),
        new THREE.CylinderGeometry(0.17, 0.17, 0.035, 8).rotateZ(Math.PI / 2).translate(0.89, 0.3, -1.32),
        new THREE.CylinderGeometry(0.17, 0.17, 0.035, 8).rotateZ(Math.PI / 2).translate(-0.89, 0.3, 1.32),
        new THREE.CylinderGeometry(0.17, 0.17, 0.035, 8).rotateZ(Math.PI / 2).translate(0.89, 0.3, 1.32),
      ],
      false,
    ) ?? new THREE.BoxGeometry(0.1, 0.1, 0.1);
    const plateGeo = new THREE.PlaneGeometry(0.46, 0.15).rotateY(Math.PI).translate(0, 0.7, -2.14);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.25 });
    const parkGlassMat = new THREE.MeshStandardMaterial({ color: 0x232a31, roughness: 0.16, metalness: 0.2 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x22262a, roughness: 0.6, metalness: 0.2 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xc9cdd1, roughness: 0.3, metalness: 0.85 });
    const rearMat = new THREE.MeshStandardMaterial({ color: 0x6e1310, emissive: 0x380604, emissiveIntensity: 0.22, roughness: 0.5 });
    const frontMat = new THREE.MeshStandardMaterial({ color: 0xf4f7ff, emissive: 0xd6e4ff, emissiveIntensity: 0.45, roughness: 0.22 });
    const plateMat = new THREE.MeshStandardMaterial({ map: plateTexture(), roughness: 0.6 });
    const PARK_CELL = 150;
    const parkBuckets = new Map<string, number[]>();
    parkSpots.forEach((sp, i) => {
      const key = `${Math.floor(sp.x / PARK_CELL)}:${Math.floor(sp.z / PARK_CELL)}`;
      const arr = parkBuckets.get(key);
      if (arr) arr.push(i);
      else parkBuckets.set(key, [i]);
    });
    const tmpColour = new THREE.Color();
    for (const [key, idxs] of parkBuckets) {
      const parts: THREE.InstancedMesh[] = [];
      const make = (geo: THREE.BufferGeometry, mat: THREE.Material, tinted: boolean): void => {
        const mesh = new THREE.InstancedMesh(geo, mat, idxs.length);
        idxs.forEach((src, k) => {
          const sp = parkSpots[src];
          e.set(0, sp.ry, 0);
          q.setFromEuler(e);
          pos.set(sp.x, 0.05, sp.z);
          scale.set(1, 1, 1);
          m.compose(pos, q, scale);
          mesh.setMatrixAt(k, m);
          if (tinted) mesh.setColorAt(k, tmpColour.setHex(parkPaints[sp.tint]));
        });
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        group.add(mesh);
        parts.push(mesh);
      };
      make(bodyGeo, bodyMat, true);
      make(parkGlassGeo, parkGlassMat, false);
      make(darkGeo, darkMat, false);
      make(parkCapsGeo, capMat, false);
      make(parkFrontGeo, frontMat, false);
      make(parkRearGeo, rearMat, false);
      make(plateGeo, plateMat, false);
      const [kx, kz] = key.split(':').map(Number);
      for (const mesh of parts) {
        detail.push({ mesh, x: (kx + 0.5) * PARK_CELL, z: (kz + 0.5) * PARK_CELL, dist: 100 });
      }
    }
    // debug hook: where the kerbside cars are, so a capture can frame one
    (window as unknown as { __PARKSPOTS__?: typeof parkSpots }).__PARKSPOTS__ = parkSpots;
  }


  city.roads.forEach((road, i) => {
    const a = city.intersections[road.a];
    const b = city.intersections[road.b];
    const horizontal = Math.abs(a.z - b.z) < 0.01;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    pos.set((a.x + b.x) / 2, 0.05, (a.z + b.z) / 2);
    e.set(-Math.PI / 2, 0, horizontal ? Math.PI / 2 : 0);
    q.setFromEuler(e);
    scale.set(road.width, length, 1);
    m.compose(pos, q, scale);
    roadInstances.setMatrixAt(i, m);
  });
  group.add(roadInstances);

  // ---- kerbs and lane markings -----------------------------------------
  const kerbTex = kerbTexture();
  kerbTex.wrapS = kerbTex.wrapT = THREE.RepeatWrapping;
  kerbTex.repeat.set(70, 1);
  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTex, color: 0xbdb8ac, roughness: 0.9 });
  const kerbGeo = new THREE.BoxGeometry(1, 1, 1);
  kerbGeo.translate(0, 0.5, 0);
  const kerbs = new THREE.InstancedMesh(kerbGeo, kerbMat, city.roads.length * 2);
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xe8e2cc, roughness: 0.85 });
  const dashGeo = new THREE.PlaneGeometry(0.22, 3.0);
  const dashCount = city.roads.reduce((sum, road) => {
    const a = city.intersections[road.a];
    const b = city.intersections[road.b];
    return sum + Math.max(0, Math.floor(Math.hypot(b.x - a.x, b.z - a.z) / 9) - 1);
  }, 0);
  const dashes = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
  let kerbIndex = 0;
  let dashIndex = 0;

  city.roads.forEach((road) => {
    const a = city.intersections[road.a];
    const b = city.intersections[road.b];
    const horizontal = Math.abs(a.z - b.z) < 0.01;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const midX = (a.x + b.x) / 2;
    const midZ = (a.z + b.z) / 2;
    const half = road.width / 2;

    // kerbs stop short of the junction so they never cut across a crossing road
    const kerbLength = Math.max(4, length - 20);
    for (const side of [-1, 1]) {
      pos.set(midX + (horizontal ? 0 : side * (half + 0.5)), 0, midZ + (horizontal ? side * (half + 0.5) : 0));
      e.set(0, 0, 0);
      q.setFromEuler(e);
      scale.set(horizontal ? kerbLength : 0.34, 0.26, horizontal ? 0.34 : kerbLength);
      m.compose(pos, q, scale);
      kerbs.setMatrixAt(kerbIndex++, m);
    }

    if (road.kind === 'avenue' || road.kind === 'street') {
      const count = Math.max(0, Math.floor(length / 9) - 1);
      for (let i = 0; i < count; i++) {
        const t = (i + 1) / (count + 1);
        pos.set(a.x + (b.x - a.x) * t, 0.062, a.z + (b.z - a.z) * t);
        e.set(-Math.PI / 2, 0, horizontal ? Math.PI / 2 : 0);
        q.setFromEuler(e);
        scale.set(1, 1, 1);
        m.compose(pos, q, scale);
        dashes.setMatrixAt(dashIndex++, m);
      }
    }
  });

  for (let i = dashIndex; i < dashCount; i++) {
    m.makeScale(0, 0, 0);
    dashes.setMatrixAt(i, m);
  }
  kerbs.receiveShadow = true;
  kerbs.castShadow = false;
  kerbs.receiveShadow = true;
  group.add(kerbs);

  // ---- edge lines and zebra crossings ------------------------------------
  const lineMat = new THREE.MeshStandardMaterial({ color: 0xd6d0ba, roughness: 0.88 });
  const edgeGeo = new THREE.PlaneGeometry(0.14, 1);
  edgeGeo.rotateX(-Math.PI / 2);
  const edges = new THREE.InstancedMesh(edgeGeo, lineMat, city.roads.length * 2);
  const zebraGeo = new THREE.PlaneGeometry(0.55, 1);
  zebraGeo.rotateX(-Math.PI / 2);
  const zebra = new THREE.InstancedMesh(zebraGeo, lineMat, city.roads.length * 14);
  let edgeIndex = 0;
  let zebraIndex = 0;
  city.roads.forEach((road) => {
    const a = city.intersections[road.a];
    const b = city.intersections[road.b];
    const horizontal = Math.abs(a.z - b.z) < 0.01;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const midX = (a.x + b.x) / 2;
    const midZ = (a.z + b.z) / 2;
    const inset = road.width / 2 - 0.42;
    for (const sgn of [-1, 1]) {
      pos.set(midX + (horizontal ? 0 : sgn * inset), 0.062, midZ + (horizontal ? sgn * inset : 0));
      // the strip is long in z, so a road running along x needs it turned
      e.set(0, horizontal ? Math.PI / 2 : 0, 0);
      q.setFromEuler(e);
      scale.set(1, 1, Math.max(4, length - 16));
      m.compose(pos, q, scale);
      edges.setMatrixAt(edgeIndex++, m);
    }
    // a zebra crossing just inside each junction: seven equal bars, kerb to
    // kerb, with a gap the same width as a bar between them
    const setBack = (3.2 + 3.2) / Math.max(1, length);
    for (const t of [setBack, 1 - setBack]) {
      const cx = a.x + (b.x - a.x) * t;
      const cz = a.z + (b.z - a.z) * t;
      const span = road.width * 0.9;
      const bar = 0.42;
      const gap = 0.8;
      const bars = 6;
      const total = bars * bar + (bars - 1) * gap;
      for (let i = 0; i < bars; i++) {
        const off = -total / 2 + i * (bar + gap) + bar / 2;
        pos.set(cx + (horizontal ? off : 0), 0.064, cz + (horizontal ? 0 : off));
        scale.set(bar / 0.55, 1, span);
        m.compose(pos, q, scale);
        zebra.setMatrixAt(zebraIndex++, m);
      }
    }
  });
  for (let i = edgeIndex; i < edges.count; i++) {
    m.makeScale(0, 0, 0);
    edges.setMatrixAt(i, m);
  }
  for (let i = zebraIndex; i < zebra.count; i++) {
    m.makeScale(0, 0, 0);
    zebra.setMatrixAt(i, m);
  }
  edges.receiveShadow = true;
  zebra.receiveShadow = true;
  group.add(edges, zebra);

  // ---- pavement behind the kerb -----------------------------------------
  // A 2.6 m pavement on each side of every road, then the asphalt. Without it
  // the ground runs as one paved square right up to the kerb line.
  // paving slabs with visible joints: a flat pale strip reads as a white slab
  // from the street, which is exactly what the junction corners looked like
  const paveTex = pavingTexture();
  paveTex.wrapS = paveTex.wrapT = THREE.RepeatWrapping;
  paveTex.repeat.set(1, 1);
  paveTex.anisotropy = 8;
  const paveMat = new THREE.MeshStandardMaterial({ map: paveTex, color: 0xa6a299, roughness: 0.95 });
  // The pavement used to be one long box per road side with a fixed texture
  // repeat, so the slabs stretched with the segment and the joints vanished -
  // which is why the pavement read as a flat grey field. Each segment is now
  // built with UVs in metres (a 1.6 m slab) and the whole street merged into
  // one geometry, so the tiling is the same size everywhere and still costs
  // one draw call.
  const paveW = 2.0;
  const pavePieces: THREE.BufferGeometry[] = [];
  city.roads.forEach((road) => {
    const a = city.intersections[road.a];
    const b = city.intersections[road.b];
    const horizontal = Math.abs(a.z - b.z) < 0.01;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const midX = (a.x + b.x) / 2;
    const midZ = (a.z + b.z) / 2;
    const off = road.width / 2 + 1.1 + paveW / 2;
    const paveLen = Math.max(4, length - 20);
    for (const sgn of [-1, 1]) {
      const sx = horizontal ? paveLen : paveW;
      const sz = horizontal ? paveW : paveLen;
      const g = new THREE.BoxGeometry(1, 1, 1);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, (uv.getX(i) * sx) / 1.6, (uv.getY(i) * sz) / 1.6);
      }
      g.scale(sx, 0.12, sz);
      g.translate(midX + (horizontal ? 0 : sgn * off), 0.03, midZ + (horizontal ? sgn * off : 0));
      pavePieces.push(g);
    }
  });
  const paveGeo = mergeGeometries(pavePieces, false);
  pavePieces.forEach((g) => g.dispose());
  const pavements = new THREE.Mesh(paveGeo ?? new THREE.BoxGeometry(1, 1, 1), paveMat);
  pavements.receiveShadow = true;
  group.add(pavements);

  // The four corners of every junction. Pavements stop short of a crossing so
  // they never bury the zebra, which left a bare grey apron at each corner -
  // the widest, emptiest surface in the street view. Pave the corner instead.
  const cornerTex = pavingTexture();
  cornerTex.wrapS = cornerTex.wrapT = THREE.RepeatWrapping;
  cornerTex.repeat.set(4, 4);
  const cornerMat = new THREE.MeshStandardMaterial({ map: cornerTex, color: 0xafaba2, roughness: 0.95 });
  const corners = new THREE.InstancedMesh(kerbGeo, cornerMat, city.intersections.length * 4);
  let cornerIndex = 0;
  city.intersections.forEach((node) => {
    let half = 0;
    for (const road of city.roads) {
      const a = city.intersections[road.a];
      const b = city.intersections[road.b];
      if ((a === node || b === node) && road.width / 2 > half) half = road.width / 2;
    }
    const span = 11;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        pos.set(node.x + sx * (half + span / 2), 0.03, node.z + sz * (half + span / 2));
        e.set(0, 0, 0);
        q.setFromEuler(e);
        scale.set(span, 0.12, span);
        m.compose(pos, q, scale);
        corners.setMatrixAt(cornerIndex++, m);
      }
    }
  });
  for (let i = cornerIndex; i < corners.count; i++) {
    m.makeScale(0, 0, 0);
    corners.setMatrixAt(i, m);
  }
  corners.receiveShadow = true;
  group.add(corners);
  dashes.receiveShadow = true;
  group.add(dashes);

  // ---- buildings --------------------------------------------------------
  // one family for the whole city: sand, cream and pale ochre with small
  // windows. A white modern tower next to a beige walk-up reads as two cities.
  const styles: Array<{ texture: THREE.Texture; emissive: THREE.Texture; base: number; windows: number; floors: number }> = [
    { ...facadeTexture(5, 4, '#d8b48a', '#ffe6b0'), base: 0xd8b48a, windows: 5, floors: 4 },
    { ...facadeTexture(6, 6, '#e2d3b6', '#ffe3ac'), base: 0xe2d3b6, windows: 6, floors: 6 },
    { ...facadeTexture(7, 10, '#dcc39b', '#ffe9bc'), base: 0xdcc39b, windows: 7, floors: 10 },
    { ...facadeTexture(4, 2, '#e9dcc2', '#ffe6b4'), base: 0xe9dcc2, windows: 4, floors: 2 },
    { ...facadeTexture(3, 1, '#c9b593', '#ffe4ae'), base: 0xc9b593, windows: 3, floors: 1 },
    // a brick-red block and a grey concrete one, so the street is not one cream
    { ...facadeTexture(6, 7, '#a4593f', '#ffd9a0'), base: 0xa4593f, windows: 6, floors: 7 },
    { ...facadeTexture(5, 5, '#96999b', '#ffe6b8'), base: 0x96999b, windows: 5, floors: 5 },
  ];

  // debug hook: lot positions, so a capture can stand clear of a facade
  (window as unknown as { __BUILDINGS__?: unknown }).__BUILDINGS__ = city.buildings;

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  boxGeo.translate(0, 0.5, 0); // pivot at the base so scaling grows upward
  const styleMeshes: Record<number, THREE.InstancedMesh> = {};

  // Which facade a building wears. The city generator only picks building
  // types 0-4, so the brick and concrete facades above were never used: every
  // street came out cream. A stable hash of the lot position spreads them
  // through the whole city instead of leaving them dead code.
  const facadeOf = (b: { x: number; z: number; style: number }): number => {
    const h = Math.abs(Math.sin(b.x * 12.9898 + b.z * 78.233) * 43758.5453) % 1;
    if (b.style === 4) return 6; // warehouses are grey concrete
    if (h < 0.24) return 5; // brick red
    if (h < 0.52) return 6; // grey
    return b.style;
  };

  for (let style = 0; style < styles.length; style++) {
    const specs = city.buildings.filter((b) => facadeOf(b) === style);
    if (specs.length === 0) continue;
    const mat = new THREE.MeshStandardMaterial({
      map: styles[style].texture,
      emissiveMap: styles[style].emissive,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
      roughness: 0.85,
      metalness: 0.05,
    });
    const inst = new THREE.InstancedMesh(boxGeo, mat, specs.length);
    inst.castShadow = true;
    inst.receiveShadow = true;
    specs.forEach((spec, i) => {
      // a shop building starts above its shopfronts: the ground floor is left
      // open so each shop can be a real recess with depth, not a painted wall
      const lift = spec.hasShop ? 3.6 : 0;
      pos.set(spec.x, lift, spec.z);
      e.set(0, spec.rotation, 0);
      q.setFromEuler(e);
      scale.set(spec.width, Math.max(2, spec.height - lift), spec.depth);
      m.compose(pos, q, scale);
      inst.setMatrixAt(i, m);
      // every wall in a street was painted at a different time: a stable
      // hash tints each building a little warmer or cooler than its style
      const th = Math.abs(Math.sin(spec.x * 7.31 + spec.z * 3.17) * 24571.13) % 1;
      const tint = new THREE.Color(spec.colour);
      tint.multiplyScalar(0.84 + th * 0.3);
      tint.offsetHSL((th - 0.5) * 0.02, (th - 0.5) * 0.08, 0);
      inst.setColorAt(i, tint);

      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(spec.x, spec.height / 2, spec.z));
      colliders.push(
        world.createCollider(
          RAPIER.ColliderDesc.cuboid(spec.width / 2, spec.height / 2, spec.depth / 2).setFriction(0.7),
          body,
        ),
      );
    });
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    styleMeshes[style] = inst;
    group.add(inst);
  }

  // ---- rooftops ----------------------------------------------------------
  // The roof is what makes a Cairo block read as Cairo: black and white water
  // tanks, satellite dishes, a stair room, washing on a line, and air-con boxes
  // stuck on the facade. Without them every block is a stack of slabs.
  const roadDir = (b: { x: number; z: number }) => {
    let best = { d: Infinity, x: 0, z: 1 };
    for (const road of city.roads) {
      const a = city.intersections[road.a];
      const bb = city.intersections[road.b];
      const dx = bb.x - a.x;
      const dz = bb.z - a.z;
      const len2 = dx * dx + dz * dz || 1;
      let t = ((b.x - a.x) * dx + (b.z - a.z) * dz) / len2;
      t = Math.max(0, Math.min(1, t));
      const px = a.x + dx * t;
      const pz = a.z + dz * t;
      const d = Math.hypot(b.x - px, b.z - pz);
      if (d < best.d) best = { d, x: px, z: pz };
    }
    const inv = best.d > 0.001 ? 1 / best.d : 0;
    return { x: (best.x - b.x) * inv, z: (best.z - b.z) * inv };
  };

  type Spot = { x: number; y: number; z: number; ry: number; s?: number; tilt?: number };
  const tanks: Array<Spot & { dark: boolean; s: number }> = [];
  const dishes: Spot[] = [];
  const stairs: Spot[] = [];
  const lines: Spot[] = [];
  const cloths: Array<Spot & { tint: number }> = [];
  const acs: Spot[] = [];
  const balconies: Array<Spot & { laundry: boolean }> = [];

  for (const b of city.buildings) {
    if (b.style === 4) continue; // port sheds: flat tin roofs, no kit
    const top = b.height;
    const halfW = Math.max(1.4, b.width / 2 - 1.5);
    const halfD = Math.max(1.4, b.depth / 2 - 1.5);
    const dir = roadDir(b);
    const ry = Math.atan2(dir.x, dir.z);

    // a stair room tucked into one corner of most roofs
    if (Math.random() < 0.3 && b.width > 9 && b.depth > 9) {
      stairs.push({
        x: b.x + (Math.random() < 0.5 ? -1 : 1) * halfW * 0.55,
        y: top,
        z: b.z + (Math.random() < 0.5 ? -1 : 1) * halfD * 0.55,
        ry,
      });
    }

    // water tanks: black plastic or a white fibreglass one, one to three per roof
    const n = Math.random() < 0.35 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      // pushed out toward the roof edge, where a tank is visible from the street
      const sx = Math.random() < 0.5 ? -1 : 1;
      const sz = Math.random() < 0.5 ? -1 : 1;
      tanks.push({
        x: b.x + sx * halfW * (0.55 + Math.random() * 0.4),
        y: top,
        z: b.z + sz * halfD * (0.55 + Math.random() * 0.4),
        ry: Math.random() * Math.PI,
        dark: Math.random() < 0.6,
        s: 0.9 + Math.random() * 0.3,
      });
    }

    // a satellite dish or two
    const nd = Math.random() < 0.25 ? 1 : 0;
    for (let i = 0; i < nd; i++) {
      dishes.push({
        x: b.x + (Math.random() * 2 - 1) * halfW,
        y: top,
        z: b.z + (Math.random() * 2 - 1) * halfD,
        ry: ry + (Math.random() - 0.5) * 0.9,
      });
    }

    // washing on a line, stretched across the roof
    if (Math.random() < 0.12 && b.width > 10) {
      const len = Math.min(6.5, b.width * 0.55);
      const cx = b.x;
      const cz = b.z + (Math.random() * 2 - 1) * halfD * 0.6;
      lines.push({ x: cx, y: top + 1.75, z: cz, ry: Math.random() < 0.5 ? 0 : Math.PI / 2 });
      const nc = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < nc; i++) {
        cloths.push({
          x: cx + (i - (nc - 1) / 2) * (len / nc),
          y: top + 1.35,
          z: cz,
          ry: 0,
          tint: Math.floor(Math.random() * 6),
        });
      }
    }

    // air-con boxes on the street face, one every couple of floors
    const floors = Math.max(2, Math.round((b.height - (b.style === 3 ? 2 : 0)) / 3.1));
    // Two or three boxes per facade, each on its own floor and its own place
    // along the wall, at slightly different sizes: one box per building lined
    // them up in a single column down the street.
    const nAc = 1 + Math.floor(Math.random() * 3);
    const usedFloors = new Set<number>();
    for (let i = 0; i < nAc; i++) {
      let f = 1 + Math.floor(Math.random() * (floors - 1));
      for (let guard = 0; guard < 4 && usedFloors.has(f); guard++) {
        f = 1 + Math.floor(Math.random() * (floors - 1));
      }
      usedFloors.add(f);
      const slot = (i + 0.5) / nAc;
      const along = (slot - 0.5) * 1.7 * Math.max(0.5, halfW * 0.8) + (Math.random() - 0.5) * 0.9;
      const outX = -dir.z; // along the facade
      const outZ = dir.x;
      acs.push({
        x: b.x + outX * along + dir.x * (b.width / 2 * 0 + 0),
        y: f * 3.1 + 0.9,
        z: b.z + outZ * along,
        ry,
        s: 0.82 + Math.random() * 0.4,
        tilt: 0,
      });
    }

    // balconies on the street face: a slab, a railing on three sides, and
    // washing on some of them - the thing an Egyptian block has that a
    // window grid does not
    if (Math.random() < 0.55) {
      const runDepth = Math.abs(dir.x) * b.width + Math.abs(dir.z) * b.depth;
      const outX = -dir.z;
      const outZ = dir.x;
      const bays = b.width > 16 ? 2 : 1;
      for (let k = 0; k < bays; k++) {
        const along = (bays === 1 ? (Math.random() * 2 - 1) * 0.5 : (k === 0 ? -1 : 1) * 0.45) * Math.max(0.5, halfW * 0.75);
        for (let f = 1; f < floors; f++) {
          if (Math.random() < 0.45) continue;
          balconies.push({
            x: b.x + outX * along + dir.x * (runDepth / 2 + 0.42),
            y: f * 3.1 + 0.55,
            z: b.z + outZ * along + dir.z * (runDepth / 2 + 0.42),
            ry,
            laundry: Math.random() < 0.28,
          });
        }
      }
    }
  }

  if (balconies.length) {
    const slabGeo = new THREE.BoxGeometry(2.5, 0.16, 0.9);
    // a painted sheet balustrade, not eleven separate bars: the bars cost 3.6M
    // triangles across 20,000 balconies and read as nothing past ten metres
    const railBars: THREE.BufferGeometry[] = [
      new THREE.BoxGeometry(2.5, 0.07, 0.11).translate(0, 0.96, 0.43),
      new THREE.BoxGeometry(2.5, 0.92, 0.06).translate(0, 0.5, 0.43),
    ];
    const railGeo = mergeGeometries(railBars, false) ?? new THREE.BoxGeometry(2.5, 0.95, 0.05);
    const slabs = new THREE.InstancedMesh(slabGeo, new THREE.MeshStandardMaterial({ color: 0x9e9382, roughness: 0.95 }), balconies.length);
    const rails = new THREE.InstancedMesh(railGeo, new THREE.MeshStandardMaterial({ color: 0x5e6360, roughness: 0.6, metalness: 0.35 }), balconies.length);
    const clothList = balconies.filter((b) => b.laundry);
    const clothGeo = new THREE.BoxGeometry(0.42, 0.62, 0.03);
    const clothMesh = clothList.length
      ? new THREE.InstancedMesh(clothGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, side: THREE.DoubleSide }), clothList.length * 3)
      : null;
    const clothCols = [0xe8e2d4, 0xb8d4e8, 0xe8b8b8, 0xd8e0b8, 0xe8d0a0, 0xc8b8e0];
    let ci = 0;
    balconies.forEach((b, i) => {
      e.set(0, b.ry, 0);
      q.setFromEuler(e);
      pos.set(b.x, b.y, b.z);
      // each balcony is its own unit: a little narrower or wider than its
      // neighbour, so a facade does not read as one continuous horizontal band
      const bw = 0.82 + ((Math.abs(Math.round(b.x * 7 + b.z * 13 + b.y * 31)) % 100) / 100) * 0.24;
      scale.set(bw, 1, 1);
      m.compose(pos, q, scale);
      slabs.setMatrixAt(i, m);
      rails.setMatrixAt(i, m);
      if (b.laundry && clothMesh) {
        for (let k = 0; k < 3; k++) {
          const off = (k - 1) * 0.62 * bw;
          pos.set(b.x + Math.cos(b.ry) * off, b.y + 0.62, b.z - Math.sin(b.ry) * off);
          m.compose(pos, q, scale);
          clothMesh.setMatrixAt(ci, m);
          clothMesh.setColorAt(ci, new THREE.Color(clothCols[ci % clothCols.length]));
          ci++;
        }
      }
    });
    slabs.instanceMatrix.needsUpdate = true;
    rails.instanceMatrix.needsUpdate = true;
    if (clothMesh) {
      clothMesh.instanceMatrix.needsUpdate = true;
      if (clothMesh.instanceColor) clothMesh.instanceColor.needsUpdate = true;
    }
    slabs.castShadow = true;
    slabs.receiveShadow = true;
    group.add(slabs, rails);
    if (clothMesh) group.add(clothMesh);
  }

  if (tanks.length) {
    const bodyGeo = new THREE.CylinderGeometry(0.82, 0.88, 1.95, 6).translate(0, 0.98, 0);
    const lidGeo = new THREE.CylinderGeometry(0.44, 0.6, 0.3, 6).translate(0, 2.1, 0);
    const dark = new THREE.MeshStandardMaterial({ color: 0x25262a, roughness: 0.75 });
    const pale = new THREE.MeshStandardMaterial({ color: 0xb9b5a8, roughness: 0.85 });
    const lidMat = new THREE.MeshStandardMaterial({ color: 0x1d1e21, roughness: 0.8 });
    const darkList = tanks.filter((t) => t.dark);
    const paleList = tanks.filter((t) => !t.dark);
    const place = (list: Array<Spot & { s: number }>, mesh: THREE.InstancedMesh) => {
      list.forEach((t, i) => {
        pos.set(t.x, t.y, t.z);
        e.set(0, t.ry, 0);
        q.setFromEuler(e);
        scale.set(t.s, t.s, t.s);
        m.compose(pos, q, scale);
        mesh.setMatrixAt(i, m);
      });
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    };
    if (darkList.length) place(darkList, new THREE.InstancedMesh(bodyGeo, dark, darkList.length));
    if (paleList.length) place(paleList, new THREE.InstancedMesh(bodyGeo, pale, paleList.length));
    const lidMesh = new THREE.InstancedMesh(lidGeo, lidMat, tanks.length);
    tanks.forEach((t, i) => {
      pos.set(t.x, t.y, t.z);
      e.set(0, t.ry, 0);
      q.setFromEuler(e);
      scale.set(t.s, t.s, t.s);
      m.compose(pos, q, scale);
      lidMesh.setMatrixAt(i, m);
    });
    group.add(lidMesh);
  }

  if (stairs.length) {
    const geo = new THREE.BoxGeometry(2.7, 2.9, 3.1).translate(0, 1.45, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0xcdbd9e, roughness: 0.9 });
    const inst = new THREE.InstancedMesh(geo, mat, stairs.length);
    stairs.forEach((t, i) => {
      pos.set(t.x, t.y, t.z);
      e.set(0, t.ry, 0);
      q.setFromEuler(e);
      scale.set(1, 1, 1);
      m.compose(pos, q, scale);
      inst.setMatrixAt(i, m);
    });
    inst.castShadow = true;
    inst.receiveShadow = true;
    group.add(inst);
  }

  if (dishes.length) {
    const dish = new THREE.ConeGeometry(0.66, 0.3, 8, 1, true).translate(0, 0, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0xb9b7ae, roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide });
    const inst = new THREE.InstancedMesh(dish, mat, dishes.length);
    dishes.forEach((t, i) => {
      pos.set(t.x, t.y + 1.15, t.z);
      e.set(-1.05, t.ry, 0);
      q.setFromEuler(e);
      scale.set(1, 1, 1);
      m.compose(pos, q, scale);
      inst.setMatrixAt(i, m);
    });
    inst.castShadow = true;
    group.add(inst);
  }

  if (lines.length) {
    const post = new THREE.CylinderGeometry(0.05, 0.05, 1.8, 5).translate(0, 0.9, 0);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6d6a62, roughness: 0.9 });
    const posts = new THREE.InstancedMesh(post, postMat, lines.length * 2);
    lines.forEach((l, i) => {
      const len = Math.min(6.5, 6);
      const dx = Math.cos(l.ry) * len / 2;
      const dz = -Math.sin(l.ry) * len / 2;
      [1, -1].forEach((sgn, k) => {
        pos.set(l.x + dx * sgn, l.y - 1.8, l.z + dz * sgn);
        e.set(0, 0, 0);
        q.setFromEuler(e);
        scale.set(1, 1, 1);
        m.compose(pos, q, scale);
        posts.setMatrixAt(i * 2 + k, m);
      });
    });
    group.add(posts);

    const clothGeo = new THREE.BoxGeometry(0.66, 0.86, 0.03).translate(0, -0.43, 0);
    const clothMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, side: THREE.DoubleSide });
    const clothMesh = new THREE.InstancedMesh(clothGeo, clothMat, cloths.length);
    const tints = [0xf2ede0, 0xe8d6c3, 0xdfe7ee, 0xf0c9c0, 0xcfe0cd, 0xf5e2a8];
    cloths.forEach((c, i) => {
      pos.set(c.x, c.y, c.z);
      e.set(0, 0, 0);
      q.setFromEuler(e);
      scale.set(1, 1, 1);
      m.compose(pos, q, scale);
      clothMesh.setMatrixAt(i, m);
      clothMesh.setColorAt(i, new THREE.Color(tints[c.tint % tints.length]));
    });
    if (clothMesh.instanceColor) clothMesh.instanceColor.needsUpdate = true;
    clothMesh.castShadow = true;
    group.add(clothMesh);
  }

  if (acs.length) {
    // the box itself, a grille on its face and a bracket underneath
    const body = new THREE.BoxGeometry(0.8, 0.52, 0.42);
    const geo = body;
    const mat = new THREE.MeshStandardMaterial({ color: 0x9a9a94, roughness: 0.75 });
    const inst = new THREE.InstancedMesh(geo, mat, acs.length);
    acs.forEach((a, i) => {
      const dir = { x: Math.sin(a.ry), z: Math.cos(a.ry) };
      pos.set(a.x + dir.x * 0.2, a.y, a.z + dir.z * 0.2);
      e.set(0, a.ry, 0);
      q.setFromEuler(e);
      const sc = a.s ?? 1;
      scale.set(sc, sc, sc);
      m.compose(pos, q, scale);
      inst.setMatrixAt(i, m);
    });
    inst.castShadow = true;
    group.add(inst);
  }

  // ---- street level ------------------------------------------------------
  // A wall of windows from the pavement up reads as a barracks. Every building
  // that fronts a street gets a shop on its ground floor: a dark shop band, a
  // steel shutter, a door, a lit sign and a 4-6 m awning.
  // ---- ground-floor shops ------------------------------------------------
  // A flat dark box stuck on the facade is not a shop, and one shutter across
  // a whole 16 m building reads as a row of garage doors. Each building's
  // frontage is cut into 4-6 m shops: a plaster pier between them, a framed
  // opening with a lit interior, a ribbed steel shutter and a glazed front, a
  // thick fabric awning on its brackets, and a painted sign above the awning.
  const streetBuildings = city.buildings.filter((b) => b.hasShop);
  if (streetBuildings.length) {
    const dirTo = (b: { x: number; z: number }) => {
      let best = { d: Infinity, x: 0, z: 1 };
      for (const road of city.roads) {
        const a = city.intersections[road.a];
        const bb = city.intersections[road.b];
        const dx = bb.x - a.x;
        const dz = bb.z - a.z;
        const len2 = dx * dx + dz * dz || 1;
        let t = ((b.x - a.x) * dx + (b.z - a.z) * dz) / len2;
        t = Math.max(0, Math.min(1, t));
        const px = a.x + dx * t;
        const pz = a.z + dz * t;
        const d = Math.hypot(b.x - px, b.z - pz);
        if (d < best.d) best = { d, x: px, z: pz };
      }
      const inv = best.d > 0.001 ? 1 / best.d : 0;
      return { x: (best.x - b.x) * inv, z: (best.z - b.z) * inv };
    };

    type Shop = { x: number; z: number; yaw: number; w: number; k: number; open: boolean };
    const shops: Shop[] = [];
    const piers: Shop[] = [];
    for (const b of streetBuildings) {
      const dir = dirTo(b);
      const yaw = Math.atan2(dir.x, dir.z);
      const faceDist = Math.abs(dir.x) * (b.width / 2) + Math.abs(dir.z) * (b.depth / 2);
      const frontage = Math.min(Math.abs(dir.x) > 0.5 ? b.depth : b.width, 24);
      if (frontage < 3.5) continue;
      const count = Math.max(1, Math.round(frontage / 5.2));
      const w = frontage / count;
      const fx = b.x + dir.x * faceDist;
      const fz = b.z + dir.z * faceDist;
      const sx = -dir.z;
      const sz = dir.x;
      for (let j = 0; j < count; j++) {
        const off = -frontage / 2 + w * (j + 0.5);
        // open or shut has to be a property of the place, not of the page
        // load: Math.random() gave a different street every refresh
        const seed = Math.abs(Math.sin((fx + sx * off) * 12.9898 + (fz + sz * off) * 78.233) * 43758.5453) % 1;
        shops.push({ x: fx + sx * off, z: fz + sz * off, yaw, w, k: shops.length, open: seed < 0.62 });
      }
      for (let j = 0; j <= count; j++) {
        const off = -frontage / 2 + w * j;
        piers.push({ x: fx + sx * off, z: fz + sz * off, yaw, w: 0.62, k: 0, open: false });
      }
    }

    // spatial chunks: an InstancedMesh is all-or-nothing for the frustum, so
    // one mesh per 220 m cell lets the renderer drop whatever is off screen
    const CHUNK = 320;
    const chunked = (
      items: Shop[],
      geo: THREE.BufferGeometry,
      mat: THREE.Material | THREE.Material[],
      fill: (item: Shop, mesh: THREE.InstancedMesh, i: number) => void,
      shadow = true,
      detailDist = Infinity,
    ): THREE.InstancedMesh[] => {
      const buckets = new Map<string, Shop[]>();
      for (const item of items) {
        const key = `${Math.floor(item.x / CHUNK)}:${Math.floor(item.z / CHUNK)}`;
        const arr = buckets.get(key);
        if (arr) arr.push(item);
        else buckets.set(key, [item]);
      }
      const out: THREE.InstancedMesh[] = [];
      for (const [key, arr] of buckets) {
        const mesh = new THREE.InstancedMesh(geo, mat, arr.length);
        arr.forEach((item, i) => fill(item, mesh, i));
        if (detailDist < Infinity) {
          // the chunk key is the cell, so its centre is the distance anchor
          const [kx, kz] = key.split(':').map(Number);
          detail.push({ mesh, x: (kx + 0.5) * CHUNK, z: (kz + 0.5) * CHUNK, dist: detailDist });
        }
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.castShadow = shadow;
        mesh.receiveShadow = true;
        group.add(mesh);
        out.push(mesh);
      }
      return out;
    };

    const unit = new THREE.BoxGeometry(1, 1, 1);
    const names: Array<[string, string, string]> = [
      ['بقالة الأمانة', '#123d2a', '#f3e2b0'],
      ['صيدلية النور', '#0f2f52', '#eaf4ff'],
      ['كشري التحرير', '#5a1c10', '#ffe1a8'],
      ['موبايلات السلام', '#1b1b1f', '#9be7c4'],
      ['حلاق الأسطى', '#3a1f4d', '#ffd9f0'],
      ['مخبز أبو خالد', '#4a2c10', '#ffe8b8'],
      ['سوبر ماركت المدينة', '#123a44', '#d9f4ff'],
      ['قطع غيار السيد', '#2a2a2e', '#ffcf8a'],
    ];

    const place = (
      mesh: THREE.InstancedMesh,
      i: number,
      item: Shop,
      out: number,
      along: number,
      y: number,
      w: number,
      h: number,
      d: number,
      tiltX = 0,
    ) => {
      const qq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), item.yaw);
      if (tiltX) qq.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tiltX));
      pos.set(item.x + Math.sin(item.yaw) * out - Math.cos(item.yaw) * along, y, item.z + Math.cos(item.yaw) * out + Math.sin(item.yaw) * along);
      scale.set(w, h, d);
      m.compose(pos, qq, scale);
      mesh.setMatrixAt(i, m);
    };
    // same transform, but written into a matrix for the batch builder
    const placeM = (item: Shop, out: number, along: number, y: number, w: number, h: number, d: number, tiltX = 0) => {
      const qq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), item.yaw);
      if (tiltX) qq.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tiltX));
      pos.set(item.x + Math.sin(item.yaw) * out - Math.cos(item.yaw) * along, y, item.z + Math.cos(item.yaw) * out + Math.sin(item.yaw) * along);
      scale.set(w, h, d);
      return new THREE.Matrix4().compose(pos, qq, scale);
    };

    // ---- one batched draw call per cell -----------------------------------
    // Every piece of shop detail used to be its own instanced mesh per type per
    // cell, which is dozens of draw calls for a single shopfront. A BatchedMesh
    // keeps one copy of each geometry and draws every instance in one call, with
    // per-instance matrices and colours, so the same detail costs one call per
    // cell instead of one per type.
    type BatchPiece = { key: string; geo: THREE.BufferGeometry; matrix: THREE.Matrix4; colour: number };
    const BATCH_CELL = 620;
    const batchCells = new Map<string, BatchPiece[]>();
    const batchGeos = new Map<string, THREE.BufferGeometry>();
    const batchMatrix = new THREE.Matrix4();
    const batchAdd = (
      items: Shop[],
      key: string,
      geo: THREE.BufferGeometry,
      colour: number | ((sp: Shop) => number),
      transform: (sp: Shop, out: THREE.Matrix4) => void,
      group = 'plain',
    ): void => {
      if (!batchGeos.has(key)) {
        const clean = geo.clone();
        clean.deleteAttribute('uv');
        batchGeos.set(key, clean);
      }
      for (const sp of items) {
        transform(sp, batchMatrix);
        const cell = `${group}|${Math.floor(sp.x / BATCH_CELL)}:${Math.floor(sp.z / BATCH_CELL)}`;
        let list = batchCells.get(cell);
        if (!list) {
          list = [];
          batchCells.set(cell, list);
        }
        list.push({
          key,
          geo,
          matrix: batchMatrix.clone(),
          colour: typeof colour === 'number' ? colour : colour(sp),
        });
      }
    };
    const buildBatches = (mat: THREE.Material, matGroup = 'plain'): void => {
      for (const [cell, pieces] of batchCells) {
        if (!cell.startsWith(`${matGroup}|`)) continue;
        const uniques = new Map<string, THREE.BufferGeometry>();
        let verts = 0;
        let indices = 0;
        for (const p of pieces) {
          if (uniques.has(p.key)) continue;
          const g = batchGeos.get(p.key) ?? p.geo;
          uniques.set(p.key, g);
          verts += g.attributes.position.count;
          indices += g.index ? g.index.count : g.attributes.position.count;
        }
        const mesh = new THREE.BatchedMesh(pieces.length, verts, indices, mat);
        const ids = new Map<string, number>();
        for (const [key, g] of uniques) ids.set(key, mesh.addGeometry(g));
        const colour = new THREE.Color();
        for (const p of pieces) {
          const iid = mesh.addInstance(ids.get(p.key) ?? 0);
          mesh.setMatrixAt(iid, p.matrix);
          mesh.setColorAt(iid, colour.setHex(p.colour));
        }
        mesh.computeBoundingSphere();
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        group.add(mesh);
        const [kx, kz] = cell.slice(matGroup.length + 1).split(':').map(Number);
        detail.push({ mesh, x: (kx + 0.5) * BATCH_CELL, z: (kz + 0.5) * BATCH_CELL, dist: 120 });
      }
    };

    const plaster = plasterTexture();
    plaster.repeat.set(2, 1);
    const plasterMat = new THREE.MeshStandardMaterial({ map: plaster, color: 0xffffff, roughness: 0.95 });

    const openShops = shops.filter((sp) => sp.open);
    const closedShops = shops.filter((sp) => !sp.open);
    chunked(closedShops, unit, new THREE.MeshStandardMaterial({ color: 0x1a1a1c, emissive: 0xffc074, emissiveIntensity: 0.35, roughness: 0.9 }), (sp, mesh, i) => {
      place(mesh, i, sp, 0.01, 0, 1.45, sp.w * 0.84, 2.85, 0.1);
    });
    // the open shop is a recess cut into the building: back wall 2.5 m in,
    // dark side walls and ceiling, a lit panel on the ceiling, stock on the
    // shelves. This is what separates a shop from a wall painted beige.
    batchAdd(openShops, 'recessWall', unit, 0x8b7f6e, (sp, out) => out.copy(placeM(sp, -2.45, 0, 1.65, sp.w * 0.94, 3.3, 0.12)));
    for (const sgn of [-1, 1]) {
      batchAdd(openShops, 'recessSide', unit, 0x4a423a, (sp, out) => out.copy(placeM(sp, -1.22, sgn * (sp.w / 2 - 0.07), 1.65, 0.14, 3.3, 2.5)));
    }
    batchAdd(openShops, 'recessCeil', unit, 0x6f6656, (sp, out) => out.copy(placeM(sp, -1.22, 0, 3.24, sp.w, 0.14, 2.5)));
    batchAdd(openShops, 'recessSoffit', unit, 0xbdb4a2, (sp, out) => out.copy(placeM(sp, -0.1, 0, 3.32, sp.w, 0.12, 0.5)));
    batchAdd(openShops, 'recessFloor', unit, 0x6d6156, (sp, out) => out.copy(placeM(sp, -1.22, 0, 0.05, sp.w * 0.96, 0.1, 2.5)));
    // a shop is not shelves alone: someone stands behind the counter, there is
    // a clock and a framed notice on the wall, and the floor is tiled
    batchAdd(openShops, 'tile', unit, 0x8a8074, (sp, out) => out.copy(placeM(sp, -1.22, 0, 0.11, sp.w * 0.9, 0.02, 2.3)));
    batchAdd(openShops, 'clock', new THREE.CylinderGeometry(0.16, 0.16, 0.05, 12).rotateX(Math.PI / 2), 0xe6e2d6, (sp, out) => out.copy(placeM(sp, -2.36, sp.w * 0.18, 2.5, 1, 1, 1)));
    batchAdd(openShops, 'poster', unit, 0xd8cfb4, (sp, out) => out.copy(placeM(sp, -2.37, -sp.w * 0.22, 1.9, 0.5, 0.7, 0.02)));
    const keeperCols = [0x3f5a6b, 0x8a6f5a, 0x9a8f6a, 0x6d7f5e, 0x7a4a4a, 0xdad3c4];
    batchAdd(openShops, 'keeperBody', new THREE.CylinderGeometry(0.17, 0.2, 0.7, 8), (sp) => keeperCols[sp.k % keeperCols.length], (sp, out) => out.copy(placeM(sp, -2.05, -sp.w * 0.1, 1.0, 1, 1, 1)));
    batchAdd(openShops, 'keeperHead', new THREE.SphereGeometry(0.115, 10, 8), 0xa9744f, (sp, out) => out.copy(placeM(sp, -2.05, -sp.w * 0.1, 1.45, 1, 1, 1)));
    // a warm strip light on the ceiling of the recess
    chunked(openShops, unit, new THREE.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffd79a, emissiveIntensity: 3.6, roughness: 0.6 }), (sp, mesh, i) => {
      place(mesh, i, sp, -1.1, 0, 3.12, sp.w * 0.6, 0.08, 0.34);
    }, false, 82);
    // stock on the back wall, and a counter in front of it
    // real boards on uprights, 32 cm deep, standing off the back wall: a shelf
    // painted on the plaster disappears the moment the recess is in shadow
    const stockGeo = mergeGeometries(
      [
        ...[1.9, 1.35, 0.8].map((y) => new THREE.BoxGeometry(1, 0.05, 0.32).translate(0, y, -1.62)),
        new THREE.BoxGeometry(0.05, 1.85, 0.3).translate(-0.5, 1.1, -1.62),
        new THREE.BoxGeometry(0.05, 1.85, 0.3).translate(0.5, 1.1, -1.62),
        new THREE.BoxGeometry(1, 0.04, 0.06).translate(0, 1.16, -1.79),
      ],
      false,
    ) ?? new THREE.BoxGeometry(1, 0.06, 0.34);
    batchAdd(openShops, 'stock', stockGeo, 0x8a6642, (sp, out) => out.copy(placeM(sp, 0, 0, 0, sp.w * 0.72, 1, 1)));
    // boxes and tins on the shelves, so the stock reads as goods
    // packaging on a shelf is beige, board, tin and faded print - saturated
    // primaries read as painted cubes, not as stock
    const goodsCols = [0xb5a68c, 0x9a968c, 0x7d5f42, 0x3c4a55, 0x8c4438, 0x5e6b52];
    batchAdd(openShops, 'goods', unit, (sp) => goodsCols[sp.k % goodsCols.length], (sp, out) => out.copy(placeM(sp, -1.42, -sp.w * 0.16, 1.95, 0.3, 0.36, 0.3)));
    batchAdd(openShops, 'goods', unit, (sp) => goodsCols[(sp.k + 1) % goodsCols.length], (sp, out) => out.copy(placeM(sp, -1.42, sp.w * 0.04, 1.95, 0.3, 0.28, 0.28)));
    batchAdd(openShops, 'goods', unit, (sp) => goodsCols[(sp.k + 3) % goodsCols.length], (sp, out) => out.copy(placeM(sp, -1.42, sp.w * 0.24, 1.95, 0.3, 0.34, 0.28)));
    batchAdd(openShops, 'counter', unit, 0x8a6a44, (sp, out) => out.copy(placeM(sp, -1.5, 0, 0.48, sp.w * 0.5, 0.95, 0.5)));
    // two more rows of goods so a shelf is stocked, not decorated
    batchAdd(openShops, 'goods', unit, (sp) => goodsCols[(sp.k + 2) % goodsCols.length], (sp, out) => out.copy(placeM(sp, -1.45, -sp.w * 0.22, 1.4, sp.w * 0.2, 0.3, 0.28)));
    batchAdd(openShops, 'goods', unit, (sp) => goodsCols[(sp.k + 4) % goodsCols.length], (sp, out) => out.copy(placeM(sp, -1.45, sp.w * 0.22, 1.4, sp.w * 0.2, 0.28, 0.28)));
    // crates stacked just inside the opening: what you actually see from the
    // street, since the back wall is two metres in and in its own shadow
    batchAdd(openShops, 'crate', unit, (sp) => goodsCols[(sp.k + 1) % goodsCols.length], (sp, out) => out.copy(placeM(sp, -0.55, -sp.w * 0.33, 0.35, 0.5, 0.62, 0.5)));
    batchAdd(openShops, 'crate', unit, (sp) => goodsCols[(sp.k + 3) % goodsCols.length], (sp, out) => out.copy(placeM(sp, -0.62, sp.w * 0.31, 0.28, 0.44, 0.48, 0.44)));
    // a shelf run down the side wall, not just the back
    const sideShelf = mergeGeometries(
      [1.75, 1.15, 0.6].map((y) => new THREE.BoxGeometry(0.34, 0.08, 1).translate(-1.95, y, 0)),
      false,
    ) ?? new THREE.BoxGeometry(0.32, 0.07, 1);
    batchAdd(openShops, 'sideShelf', sideShelf, 0x8a6a44, (sp, out) => out.copy(placeM(sp, 0, -sp.w * 0.3, 0, 1, 1, sp.w * 0.5)));
    batchAdd(openShops, 'goods', unit, (sp) => goodsCols[(sp.k + 5) % goodsCols.length], (sp, out) => out.copy(placeM(sp, -1.86, -sp.w * 0.3, 1.8, 0.34, 0.3, sp.w * 0.34)));
    batchAdd(openShops, 'goods', unit, (sp) => goodsCols[(sp.k + 2) % goodsCols.length], (sp, out) => out.copy(placeM(sp, -1.86, -sp.w * 0.3, 1.26, 0.34, 0.3, sp.w * 0.34)));

    // a glass-front fridge against one side wall
    const fridgeGeo = mergeGeometries(
      [
        new THREE.BoxGeometry(0.62, 1.75, 0.6).translate(0, 0.88, 0),
        new THREE.BoxGeometry(0.5, 1.2, 0.06).translate(0, 1.15, 0.31),
      ],
      false,
    ) ?? new THREE.BoxGeometry(0.62, 1.75, 0.6);
    batchAdd(openShops, 'fridge', fridgeGeo, 0xe8e6de, (sp, out) => out.copy(placeM(sp, -2.0, -sp.w * 0.36, 0, 1, 1, 1)));
    // a price board on the back wall and hanging strips at the opening
    batchAdd(openShops, 'board', new THREE.PlaneGeometry(1, 1), 0xf0ead8, (sp, out) => out.copy(placeM(sp, -2.36, sp.w * 0.24, 2.1, 0.9, 0.6, 1)));
    batchAdd(openShops, 'strip', unit, 0xd8cfb4, (sp, out) => out.copy(placeM(sp, -0.15, sp.w * 0.3, 2.1, 0.5, 0.8, 0.04)));

    // the shutter rolled up on its barrel under the sign
    const coilGeo = new THREE.CylinderGeometry(0.085, 0.085, 1, 10).rotateZ(Math.PI / 2);
    batchAdd(openShops, 'coil', coilGeo, 0xffffff, (sp, out) => out.copy(placeM(sp, 0.18, 0, 2.86, sp.w * 0.84, 1, 1)), 'shutter');
    const shutterTints = [0xffffff, 0xc0a184, 0xa8aeb2, 0x9aa894, 0xd8cbb4, 0xb08c72];
    batchAdd(closedShops, 'shutter', unit, (sp) => shutterTints[sp.k % shutterTints.length], (sp, out) => out.copy(placeM(sp, 0.15, -sp.w * 0.2, 1.35, sp.w * 0.36, 2.55, 0.09)), 'shutter');
    // a padlock, a notice pasted on the metal, a boarded panel: a shut shop is
    // not one flat colour repeated down the street
    // a light steel padlock and a dark rust bloom, both big enough to read
    // from the far side of the road
    batchAdd(closedShops.filter((sp) => sp.k % 3 === 0), 'padlock', unit, 0xc9cdd1, (sp, out) => out.copy(placeM(sp, 0.21, -sp.w * 0.2, 0.66, 0.22, 0.3, 0.16)));
    batchAdd(closedShops.filter((sp) => sp.k % 4 === 1), 'notice', unit, 0xe8e2cc, (sp, out) => out.copy(placeM(sp, 0.2, sp.w * 0.05, 1.9, 0.42, 0.3, 0.02)));
    batchAdd(closedShops.filter((sp) => sp.k % 5 === 2), 'board', unit, 0x8a6a44, (sp, out) => out.copy(placeM(sp, 0.21, sp.w * 0.1, 1.5, sp.w * 0.34, 0.5, 0.04)));
    // rust running down from the bottom of the shutter, and a second notice on
    // the ones that have none: a shut shop still has a story on it
    batchAdd(closedShops.filter((sp) => sp.k % 2 === 0), 'rust', unit, 0x5a3a22, (sp, out) => out.copy(placeM(sp, 0.205, -sp.w * 0.2 + (sp.k % 3 - 1) * 0.45, 0.42, 0.34, 0.8, 0.02)));
    batchAdd(closedShops.filter((sp) => sp.k % 4 !== 1), 'notice', unit, 0xdfd8c0, (sp, out) => out.copy(placeM(sp, 0.2, -sp.w * 0.05, 2.0, 0.3, 0.22, 0.02)));
    chunked(
      closedShops,
      unit,
      new THREE.MeshStandardMaterial({ color: 0x2c3d44, roughness: 0.1, metalness: 0.5, transparent: true, opacity: 0.55 }),
      (sp, mesh, i) => {
        place(mesh, i, sp, 0.15, sp.w * 0.21, 1.3, sp.w * 0.36, 2.35, 0.07);
      },
    );
    // a lit strip under each open shop's soffit: from the street the interior
    // was a dark hole between a bright awning and a bright pavement
    chunked(
      openShops,
      new THREE.BoxGeometry(0.42, 0.05, 1.1),
      new THREE.MeshStandardMaterial({ color: 0xfff3d2, emissive: 0xffe4a8, emissiveIntensity: 1.5, roughness: 0.5 }),
      (sp, mesh, i) => {
        place(mesh, i, sp, -1.75, 0, 2.96, 1, 1, 1);
      },
      false,
    );
    // and a warm bounce on the back wall of the recess, so the inside reads as
    // a room rather than a painted panel
    chunked(
      openShops,
      new THREE.BoxGeometry(0.04, 1.6, 1.0),
      new THREE.MeshStandardMaterial({ color: 0xb9a888, emissive: 0x6b5330, emissiveIntensity: 0.5, roughness: 0.9 }),
      (sp, mesh, i) => {
        place(mesh, i, sp, -2.4, 0, 2.1, 1, 1, sp.w * 0.5);
      },
      false,
    );

    // canvas stretched on a frame, not a board: three strips with a fall
    // between them so the top surface bends instead of reading flat
    const awnGeo = mergeGeometries(
      [
        new THREE.BoxGeometry(1, 0.05, 0.55).rotateX(0.1).translate(0, 0.02, -0.5),
        new THREE.BoxGeometry(1, 0.05, 0.55).rotateX(-0.02).translate(0, -0.03, 0),
        new THREE.BoxGeometry(1, 0.05, 0.55).rotateX(-0.14).translate(0, -0.09, 0.5),
        new THREE.BoxGeometry(1, 0.36, 0.06).translate(0, -0.3, 0.76),
      ],
      false,
    ) ?? new THREE.BoxGeometry(1, 0.09, 1.3);
    // the steel it hangs on: a front rail under the hem and two struts back to
    // the wall, so the awning is carried rather than stuck to the plaster
    const awnArmGeo = mergeGeometries(
      [
        new THREE.BoxGeometry(1, 0.06, 0.06).translate(0, -0.13, 0.74),
        new THREE.BoxGeometry(0.045, 0.045, 1.45).rotateX(-0.34).translate(-0.44, -0.3, 0.05),
        new THREE.BoxGeometry(0.045, 0.045, 1.45).rotateX(-0.34).translate(0.44, -0.3, 0.05),
      ],
      false,
    ) ?? new THREE.BoxGeometry(1, 0.05, 0.05);
    // dusty canvas, sun-faded: a saturated flat panel reads as a painted board
    const awningCols = [0x7a4f46, 0x3f6b74, 0x4a6b4a, 0x8a7f5c, 0x6a4a62, 0x6f5a48];
    batchAdd(shops, 'awning', awnGeo, (sp) => awningCols[sp.k % awningCols.length], (sp, out) => out.copy(placeM(sp, 0.72, 0, 3.24, Math.min(sp.w * 0.94, 3.0), 1, 1, -0.26)));
    batchAdd(shops, 'awningArm', awnArmGeo, 0x5b5f63, (sp, out) => out.copy(placeM(sp, 0.72, 0, 3.24, Math.min(sp.w * 0.94, 3.0), 1, 1, -0.26)), 'awningArm');
    // the hanging edge: woven fabric with a scalloped hem, not a straight board
    const valTex = awningValanceTexture();
    const valMat = new THREE.MeshStandardMaterial({
      map: valTex,
      color: 0xffffff,
      roughness: 0.95,
      transparent: true,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
    });
    const valGeo = new THREE.PlaneGeometry(1, 0.34);
    batchAdd(shops, 'valance', valGeo, (sp) => new THREE.Color(awningCols[sp.k % awningCols.length]).multiplyScalar(0.86).getHex(), (sp, out) => out.copy(placeM(sp, 1.24, 0, 3.0, Math.min(sp.w * 0.94, 3.0), 1, 1)), 'valance');

    const signMeshes: Array<{ meshes: THREE.InstancedMesh[] }> = names.map(() => ({ meshes: [] }));
    for (let k = 0; k < names.length; k++) {
      const tex = shopSignTexture(names[k][0], names[k][1], names[k][2]);
      const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.6 });
      const mine = shops.filter((sp) => sp.k % names.length === k);
      signMeshes[k].meshes = chunked(mine, unit, mat, (sp, mesh, i) => {
        place(mesh, i, sp, 0.2, 0, 3.86, sp.w * 0.72, sp.w * 0.18, 0.14);
      }, true, 150);
    }

    batchAdd(piers, 'pier', unit, 0xa89e88, (pr, out) => out.copy(placeM(pr, 0.12, 0, 1.75, pr.w, 3.5, 0.5)));
    // a cornice over the shopfronts: the strip between the signs and the first
    // floor windows was a bare band of plaster the length of the block
    batchAdd(shops, 'cornice', unit, 0x8a8271, (sp, out) => out.copy(placeM(sp, 0.2, 0, 4.42, sp.w, 0.22, 0.34)));
    batchAdd(shops, 'stringCourse', unit, 0x7d7566, (sp, out) => out.copy(placeM(sp, 0.16, 0, 4.06, sp.w, 0.1, 0.2)));
    // the band above the signs was a bare strip of plaster the length of the
    // block: a moulding, a row of vent grilles and a small plaque break it
    batchAdd(shops, 'moulding', unit, 0x6f6a5c, (sp, out) => out.copy(placeM(sp, 0.12, 0, 4.86, sp.w, 0.12, 0.12)));
    batchAdd(shops.filter((sp) => sp.k % 5 === 0), 'vent', unit, 0x55524a, (sp, out) => out.copy(placeM(sp, 0.04, -sp.w * 0.24, 5.1, 0.44, 0.28, 0.05)));
    buildBatches(plasterMat, 'plaster');
    buildBatches(new THREE.MeshStandardMaterial({ map: shutterTexture(), color: 0xb6bdc2, roughness: 0.5, metalness: 0.35 }), 'shutter');
    buildBatches(valMat, 'valance');
    buildBatches(new THREE.MeshStandardMaterial({ color: 0x6d7175, roughness: 0.75, metalness: 0.15 }), 'awningArm');
    buildBatches(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), 'plain');

    // light spilling out of the open shops: a warm patch on the pavement in
    // front of every open frontage, drawn additively and faded in at night
    if (openShops.length) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      if (g) {
        const grad = g.createRadialGradient(64, 64, 2, 64, 64, 62);
        grad.addColorStop(0, 'rgba(255, 214, 150, 0.75)');
        grad.addColorStop(0.3, 'rgba(255, 208, 145, 0.34)');
        grad.addColorStop(0.62, 'rgba(255, 203, 138, 0.14)');
        grad.addColorStop(1, 'rgba(255, 200, 130, 0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 128, 128);
      }
      const shopPoolMat = new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(c),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const geo = new THREE.PlaneGeometry(7, 6).rotateX(-Math.PI / 2);
      const mesh = new THREE.InstancedMesh(geo, shopPoolMat, openShops.length);
      mesh.renderOrder = 3;
      openShops.forEach((sp, i) => {
        const qq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), sp.yaw);
        pos.set(sp.x + Math.sin(sp.yaw) * 2.2, 0.2, sp.z + Math.cos(sp.yaw) * 2.2);
        m.compose(pos, qq, scale.set(1, 1, 1));
        mesh.setMatrixAt(i, m);
      });
      mesh.frustumCulled = false;
      group.add(mesh);
      (window as unknown as { __SHOPPOOLS__?: unknown }).__SHOPPOOLS__ = shopPoolMat;
    }

    // the lifted building needs its own ground-floor side walls, or you can see
    // straight through the block between the shopfronts
    const sideWalls: Shop[] = [];
    for (const b of streetBuildings) {
      const dir = dirTo(b);
      const yaw = Math.atan2(dir.x, dir.z);
      const along = Math.abs(dir.x) > 0.5 ? b.depth : b.width;
      const runDepth = Math.abs(dir.x) * b.width + Math.abs(dir.z) * b.depth;
      const sx = -dir.z;
      const sz = dir.x;
      for (const sgn of [-1, 1]) {
        sideWalls.push({
          x: b.x + sx * sgn * (along / 2 - 0.1),
          z: b.z + sz * sgn * (along / 2 - 0.1),
          yaw,
          w: runDepth,
          k: 0,
          open: false,
        });
      }
    }
    // ground-floor side walls face the street at a corner, so they carry
    // grilled windows on a 3.4 m pitch instead of reading as blank plaster
    const wallWins: { x: number; z: number; ry: number }[] = [];
    for (const b of streetBuildings) {
      const dir = dirTo(b);
      const yaw = Math.atan2(dir.x, dir.z);
      const along = Math.abs(dir.x) > 0.5 ? b.depth : b.width;
      const runDepth = Math.abs(dir.x) * b.width + Math.abs(dir.z) * b.depth;
      const sx = -dir.z;
      const sz = dir.x;
      const lzX = Math.sin(yaw);
      const lzZ = Math.cos(yaw);
      for (const sgn of [-1, 1]) {
        const cx = b.x + sx * sgn * (along / 2 - 0.1);
        const cz = b.z + sz * sgn * (along / 2 - 0.1);
        const n = Math.max(1, Math.min(6, Math.floor((runDepth - 2) / 3.4)));
        for (let k = 0; k < n; k++) {
          const t = (k - (n - 1) / 2) * 3.4;
          wallWins.push({
            x: cx + lzX * t + sx * sgn * 0.055,
            z: cz + lzZ * t + sz * sgn * 0.055,
            ry: yaw + (sgn > 0 ? -Math.PI / 2 : Math.PI / 2),
          });
        }
      }
    }
    if (wallWins.length) {
      // a plane per window, not a box with a frame: the city has thousands of
      // these walls, and two box instances each cost a million extra triangles
      const gw = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(0.85, 1.0),
        new THREE.MeshStandardMaterial({ map: windowTexture(), roughness: 0.4, metalness: 0.1 }),
        wallWins.length,
      );
      const qq = new THREE.Quaternion();
      wallWins.forEach((w, i) => {
        qq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), w.ry);
        pos.set(w.x, 2.15, w.z);
        scale.set(1, 1, 1);
        m.compose(pos, qq, scale);
        gw.setMatrixAt(i, m);
      });
      gw.instanceMatrix.needsUpdate = true;
      group.add(gw);
    }

    // and a back wall: without it a lifted building is open from the far side
    const backWalls: Shop[] = [];
    for (const b of streetBuildings) {
      const dir = dirTo(b);
      const yaw = Math.atan2(dir.x, dir.z);
      const along = Math.abs(dir.x) > 0.5 ? b.depth : b.width;
      const runDepth = Math.abs(dir.x) * b.width + Math.abs(dir.z) * b.depth;
      backWalls.push({
        x: b.x - dir.x * (runDepth / 2 - 0.1),
        z: b.z - dir.z * (runDepth / 2 - 0.1),
        yaw,
        w: along + 0.4,
        k: 0,
        open: false,
      });
    }
    batchAdd(backWalls, 'backWall', unit, 0xffffff, (bw, out) => {
      const qq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), bw.yaw);
      out.compose(pos.set(bw.x, 1.8, bw.z), qq, scale.set(bw.w, 3.6, 0.24));
    }, 'plaster');
    // every wall in a street was painted at a different time: tint each one
    const wallTints = [0xffffff, 0xf2e8d4, 0xe6dcc8, 0xdfe0d4, 0xf0e2c8, 0xdcd6c6];
    batchAdd(sideWalls, 'sideWall', unit, (sw) => wallTints[sw.k % wallTints.length], (sw, out) => {
      const qq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), sw.yaw);
      out.compose(pos.set(sw.x, 1.8, sw.z), qq, scale.set(0.2, 3.6, sw.w));
    }, 'plaster');
    // a painted dado along the bottom, so a ground-floor wall reads as a wall
    batchAdd(sideWalls, 'dado', unit, 0x8f8a7d, (sw, out) => {
      const qq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), sw.yaw);
      out.compose(pos.set(sw.x, 0.45, sw.z), qq, scale.set(0.26, 0.9, sw.w));
    });
    batchAdd(backWalls, 'backDado', unit, 0x8f8a7d, (bw, out) => {
      const qq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), bw.yaw);
      out.compose(pos.set(bw.x, 0.45, bw.z), qq, scale.set(bw.w, 0.9, 0.3));
    });
    // A side wall is not a plinth with a row of little windows: it carries the
    // building's own front door, its plaque, its drain pipe and its split unit.
    // Without these the ground floor reads as the building cut off at the knees.
    const wallDetail: Array<{ x: number; z: number; yaw: number; w: number; nx: number; nz: number }> = [];
    for (const b of streetBuildings) {
      const dir = dirTo(b);
      const yaw = Math.atan2(dir.x, dir.z);
      const along = Math.abs(dir.x) > 0.5 ? b.depth : b.width;
      const runDepth = Math.abs(dir.x) * b.width + Math.abs(dir.z) * b.depth;
      const sx = -dir.z;
      const sz = dir.x;
      for (const sgn of [-1, 1]) {
        wallDetail.push({
          x: b.x + sx * sgn * (along / 2 - 0.1),
          z: b.z + sz * sgn * (along / 2 - 0.1),
          yaw,
          w: runDepth,
          nx: sx * sgn,
          nz: sz * sgn,
        });
      }
    }
    // Wall detail is small: it is split into cells and switched off by distance,
    // so a street 200 m away does not pay for its door handles.
    const bit = (
      items: Array<{ x: number; y: number; z: number; yaw: number }>,
      key: string,
      geo: THREE.BufferGeometry,
      colour: number | ((it: { x: number; y: number; z: number }) => number),
    ): void => {
      batchAdd(
        items as unknown as Shop[],
        key,
        geo,
        typeof colour === 'number' ? colour : (it: Shop) => colour(it as unknown as { x: number; y: number; z: number }),
        (it, out) => {
          const bitItem = it as unknown as { x: number; y: number; z: number; yaw: number };
          const qq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), bitItem.yaw);
          out.compose(pos.set(bitItem.x, bitItem.y, bitItem.z), qq, scale.set(1, 1, 1));
        },
      );
    };

    const doorGeo = mergeGeometries(
      [
        new THREE.BoxGeometry(0.08, 2.28, 1.4).translate(-0.14, 1.17, 0),
        new THREE.BoxGeometry(0.14, 0.2, 1.9).translate(0.02, 2.56, 0),
        new THREE.BoxGeometry(0.14, 2.44, 0.22).translate(0.02, 1.22, -0.84),
        new THREE.BoxGeometry(0.14, 2.44, 0.22).translate(0.02, 1.22, 0.84),
        new THREE.BoxGeometry(0.5, 0.16, 1.98).translate(0.14, 0.08, 0),
        new THREE.BoxGeometry(0.06, 0.2, 0.05).translate(-0.06, 1.1, 0.48),
        new THREE.BoxGeometry(0.02, 2.2, 1.32).translate(-0.19, 1.17, 0),
      ],
      false,
    ) ?? new THREE.BoxGeometry(0.1, 2.3, 1.44);
    const doorBits: Array<{ x: number; y: number; z: number; yaw: number }> = [];
    const plaqueBits: Array<{ x: number; y: number; z: number; yaw: number }> = [];
    const pipeBits: Array<{ x: number; y: number; z: number; yaw: number }> = [];
    const unitBits: Array<{ x: number; y: number; z: number; yaw: number }> = [];
    for (const wd of wallDetail) {
      const lx = Math.sin(wd.yaw);
      const lz = Math.cos(wd.yaw);
      const doors = Math.max(1, Math.floor((wd.w - 3) / 10));
      for (let k = 0; k < doors; k++) {
        const t = (k - (doors - 1) / 2) * 10;
        const dx = wd.x + lx * t + wd.nx * 0.06;
        const dz = wd.z + lz * t + wd.nz * 0.06;
        doorBits.push({ x: dx, y: 0, z: dz, yaw: wd.yaw });
        plaqueBits.push({ x: wd.x + lx * (t + 1.12) + wd.nx * 0.12, y: 1.9, z: wd.z + lz * (t + 1.12) + wd.nz * 0.12, yaw: wd.yaw });
      }
      const pipes = Math.min(2, Math.max(1, Math.floor(wd.w / 18)));
      for (let k = 0; k < pipes; k++) {
        const t = (k - (pipes - 1) / 2) * 12 + 5.0;
        pipeBits.push({ x: wd.x + lx * t + wd.nx * 0.16, y: 0, z: wd.z + lz * t + wd.nz * 0.16, yaw: wd.yaw });
      }
      const units = Math.min(2, Math.max(1, Math.floor(wd.w / 16)));
      for (let k = 0; k < units; k++) {
        const t = (k - (units - 1) / 2) * 9 + 3.0;
        unitBits.push({ x: wd.x + lx * t + wd.nx * 0.08, y: 2.35, z: wd.z + lz * t + wd.nz * 0.08, yaw: wd.yaw });
      }
    }
    // electricity boxes, meters and a crate or two by the door: the small
    // clutter that stops a wall reading as a painted surface
    const boxBits: Array<{ x: number; y: number; z: number; yaw: number }> = [];
    const meterBits: Array<{ x: number; y: number; z: number; yaw: number }> = [];
    for (const wd of wallDetail) {
      const lx = Math.sin(wd.yaw);
      const lz = Math.cos(wd.yaw);
      const n = Math.min(2, Math.max(1, Math.floor(wd.w / 20)));
      for (let k = 0; k < n; k++) {
        const t = (k - (n - 1) / 2) * 11 + 2.2;
        const bx = wd.x + lx * t + wd.nx * 0.22;
        const bz = wd.z + lz * t + wd.nz * 0.22;
        if (k % 2 === 0) boxBits.push({ x: bx, y: 1.35, z: bz, yaw: wd.yaw });
        else meterBits.push({ x: bx, y: 1.6, z: bz, yaw: wd.yaw });
      }
    }
    bit(boxBits, 'elecBox', new THREE.BoxGeometry(0.22, 0.34, 0.28), 0x5f6466);
    bit(meterBits, 'meter', new THREE.BoxGeometry(0.18, 0.26, 0.22), 0x474b4d);

    const doorPaints = [0x4a3524, 0x3c2c1e, 0x5d6b70, 0x6a6f72, 0x402a1c];
    bit(doorBits, 'door', doorGeo, (it) => doorPaints[Math.abs(Math.round(it.x + it.z)) % doorPaints.length]);
    bit(plaqueBits, 'plaque', new THREE.PlaneGeometry(0.42, 0.28).rotateY(Math.PI / 2).translate(0.13, 0, 0), 0xe8e2d2);
    bit(pipeBits, 'pipe', new THREE.CylinderGeometry(0.11, 0.11, 3.4, 6).translate(0, 1.7, 0), 0x9a958a);
    bit(unitBits, 'splitUnit', new THREE.BoxGeometry(0.34, 0.5, 0.74), 0xa9a59a);

    batchAdd(sideWalls, 'band', unit, 0x8d8069, (sw, out) => {
      const qq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), sw.yaw);
      out.compose(pos.set(sw.x, 2.95, sw.z), qq, scale.set(0.24, 0.18, sw.w));
    });
  }

  // ---- props ------------------------------------------------------------
  const palms = city.props.filter((p) => p.kind === 'palm');
  if (palms.length) {
    const trunk = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.18, 0.3, 7, 6),
      new THREE.MeshStandardMaterial({ color: 0x6b5236, roughness: 0.95 }),
      palms.length,
    );
    // a palm reads by its fronds: eight tapered blades laid out and drooping,
    // not a flat green disc on a pole
    const fronds: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 8; i++) {
      const f = new THREE.CylinderGeometry(0.035, 0.2, 3.1, 4, 1, false);
      f.scale(1, 1, 0.28);
      f.translate(0, 1.55, 0);
      f.rotateX(1.15 + (i % 3) * 0.12);
      f.rotateY((i / 8) * Math.PI * 2);
      fronds.push(f);
    }
    const crownGeo = mergeGeometries(fronds, false) ?? new THREE.ConeGeometry(1.6, 0.5, 6);
    fronds.forEach((f) => f.dispose());
    const crown = new THREE.InstancedMesh(
      crownGeo,
      new THREE.MeshStandardMaterial({ color: 0x2f6b34, roughness: 0.9, side: THREE.DoubleSide }),
      palms.length,
    );
    palms.forEach((p, i) => {
      pos.set(p.x, 3.5, p.z);
      e.set(0, p.rotation, 0);
      q.setFromEuler(e);
      scale.set(1, 1, 1);
      m.compose(pos, q, scale);
      trunk.setMatrixAt(i, m);
      pos.set(p.x, 7.2, p.z);
      m.compose(pos, q, scale);
      crown.setMatrixAt(i, m);
    });
    trunk.castShadow = true;
    crown.castShadow = true;
    group.add(trunk, crown);
  }

  // A street kiosk is a body, a counter, a serving window, a lit sign band and
  // an awning over the customer's side: a plain teal box read as a placeholder
  // from across the road.
  const kiosks = city.props.filter((p) => p.kind === 'kiosk');
  if (kiosks.length) {
    const parts: Array<{ geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial }> = [
      {
        geo: new THREE.BoxGeometry(2.4, 2.25, 1.8).translate(0, 1.15, 0),
        mat: new THREE.MeshStandardMaterial({ color: 0x2f6f8a, roughness: 0.7 }),
      },
      {
        geo: new THREE.BoxGeometry(2.52, 0.22, 1.92).translate(0, 0.11, 0),
        mat: new THREE.MeshStandardMaterial({ color: 0x8d8a80, roughness: 0.95 }),
      },
      {
        geo: new THREE.BoxGeometry(2.68, 0.14, 2.08).translate(0, 2.34, 0),
        mat: new THREE.MeshStandardMaterial({ color: 0x244f61, roughness: 0.8 }),
      },
      {
        geo: new THREE.BoxGeometry(1.72, 0.92, 0.07).translate(0, 1.62, 0.9),
        mat: new THREE.MeshStandardMaterial({ color: 0x12181c, roughness: 0.35, metalness: 0.1, emissive: 0xffe6a8, emissiveIntensity: 0.18 }),
      },
      {
        geo: new THREE.BoxGeometry(1.9, 0.09, 0.42).translate(0, 1.06, 1.06),
        mat: new THREE.MeshStandardMaterial({ color: 0xb9b2a4, roughness: 0.85 }),
      },
      {
        geo: new THREE.BoxGeometry(2.2, 0.34, 0.07).translate(0, 2.14, 0.92),
        mat: new THREE.MeshStandardMaterial({ color: 0xffd98a, roughness: 0.5, emissive: 0xffc861, emissiveIntensity: 0.55 }),
      },
      {
        geo: new THREE.BoxGeometry(2.6, 0.07, 1.0).rotateX(-0.18).translate(0, 2.02, 1.28),
        mat: new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.8, side: THREE.DoubleSide }),
      },
    ];
    for (const part of parts) {
      const inst = new THREE.InstancedMesh(part.geo, part.mat, kiosks.length);
      kiosks.forEach((p, i) => {
        pos.set(p.x, 0, p.z);
        e.set(0, p.rotation, 0);
        q.setFromEuler(e);
        scale.set(1, 1, 1);
        m.compose(pos, q, scale);
        inst.setMatrixAt(i, m);
      });
      inst.castShadow = true;
      inst.receiveShadow = true;
      group.add(inst);
    }
  }

  // ---- street furniture ---------------------------------------------------
  const poles = city.props.filter((p) => p.kind === 'pole');
  if (poles.length) {
    const concrete = new THREE.MeshStandardMaterial({ color: 0x9d9a90, roughness: 0.95 });
    const shaft = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.19, 9, 8).translate(0, 4.5, 0), concrete, poles.length);
    const arm = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 0.12, 0.12).translate(0, 8.1, 0), concrete, poles.length);
    const insulators = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.18, 6),
      new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.7 }),
      poles.length * 3,
    );
    // a lamp on every other pole: the street gets real pools of light at
    // night instead of an evenly lit grey, and the heads are what the night
    // lighting hangs from in main.ts
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xfff2d4,
      emissive: 0xffcf8a,
      emissiveIntensity: 0.05,
      roughness: 0.5,
    });
    const lampArmGeo = new THREE.BoxGeometry(0.06, 0.06, 1.5).translate(0, 6.9, 0.75);
    const lampArm = new THREE.InstancedMesh(lampArmGeo, concrete, poles.length);
    const lampHeadGeo = mergeGeometries(
      [
        new THREE.BoxGeometry(0.5, 0.16, 0.3),
        new THREE.BoxGeometry(0.42, 0.1, 0.24).translate(0, -0.12, 0),
      ],
      false,
    ) ?? new THREE.BoxGeometry(0.5, 0.2, 0.3);
    const lampHead = new THREE.InstancedMesh(lampHeadGeo, lampMat, poles.length);
    const wireGeo = new THREE.BoxGeometry(0.035, 0.035, 13).translate(0, 0, 6.5);
    const wireMat = new THREE.MeshStandardMaterial({ color: 0x1d1d20, roughness: 0.9 });
    const wires = new THREE.InstancedMesh(wireGeo, wireMat, poles.length * 3);
    (window as unknown as { __LAMPS__?: unknown }).__LAMPS__ = {
      poles: poles.map((p) => ({ x: p.x, z: p.z, r: p.rotation })),
      material: lampMat,
    };
    poles.forEach((p, i) => {
      pos.set(p.x, 0, p.z);
      e.set(0, p.rotation, 0);
      q.setFromEuler(e);
      scale.set(1, 1, 1);
      m.compose(pos, q, scale);
      shaft.setMatrixAt(i, m);
      arm.setMatrixAt(i, m);
      lampArm.setMatrixAt(i, m);
      pos.set(p.x + Math.sin(p.rotation) * 1.45, 6.78, p.z + Math.cos(p.rotation) * 1.45);
      m.compose(pos, q, scale);
      lampHead.setMatrixAt(i, m);
      for (let k = 0; k < 3; k++) {
        const off = (k - 1) * 0.6;
        pos.set(p.x + Math.cos(p.rotation) * off, 8.24, p.z - Math.sin(p.rotation) * off);
        m.compose(pos, q, scale);
        insulators.setMatrixAt(i * 3 + k, m);
        pos.set(p.x + Math.cos(p.rotation) * off, 8.14, p.z - Math.sin(p.rotation) * off);
        m.compose(pos, q, scale);
        wires.setMatrixAt(i * 3 + k, m);
      }
    });
    for (const inst of [shaft, arm, insulators, wires]) {
      inst.castShadow = true;
      group.add(inst);
    }
    lampArm.castShadow = false;
    lampHead.castShadow = false;
    group.add(lampArm, lampHead);

    // the light has to land somewhere: a warm pool on the pavement under each
    // head, drawn additively and faded in with the night
    const poolTex = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      if (!g) return null;
      const grad = g.createRadialGradient(64, 64, 2, 64, 64, 62);
      grad.addColorStop(0, 'rgba(255, 220, 160, 0.85)');
      grad.addColorStop(0.45, 'rgba(255, 205, 140, 0.35)');
      grad.addColorStop(1, 'rgba(255, 200, 130, 0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(c);
    })();
    if (poolTex) {
      const poolMat = new THREE.MeshBasicMaterial({
        map: poolTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const poolGeo = new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2);
      const pools = new THREE.InstancedMesh(poolGeo, poolMat, poles.length);
      pools.renderOrder = 3;
      poles.forEach((p, i) => {
        // 0.2 m up: the pavement top is at 0.15, and a pool under it is invisible
        pos.set(p.x + Math.sin(p.rotation) * 1.45, 0.2, p.z + Math.cos(p.rotation) * 1.45);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rotation);
        scale.set(1, 1, 1);
        m.compose(pos, q, scale);
        pools.setMatrixAt(i, m);
      });
      pools.frustumCulled = false;
      group.add(pools);
      (window as unknown as { __POOLS__?: unknown }).__POOLS__ = poolMat;
    }
  }

  // benches: the generator has always placed them, and nothing drew them, so
  // half the pavement furniture was invisible
  const benches = city.props.filter((p) => p.kind === 'bench');
  if (benches.length) {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4b2e, roughness: 0.9 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.7, metalness: 0.3 });
    // three slats with a gap between them, and a back that leans: a bench was
    // reading as one orange box on legs
    const seatSlats: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 3; k++) {
      seatSlats.push(new THREE.BoxGeometry(1.8, 0.055, 0.12).translate(0, 0.46, 0.15 - k * 0.15));
    }
    for (let k = 0; k < 3; k++) {
      seatSlats.push(new THREE.BoxGeometry(1.8, 0.115, 0.05).rotateX(-0.22).translate(0, 0.62 + k * 0.14, -0.235 - k * 0.03));
    }
    const seatGeo = mergeGeometries(seatSlats, false) ?? new THREE.BoxGeometry(1.8, 0.08, 0.46);
    seatSlats.forEach((g) => g.dispose());
    const legGeo = mergeGeometries(
      [
        // an iron leg at each end: a front and a back post on a foot plate
        new THREE.BoxGeometry(0.06, 0.46, 0.06).translate(-0.78, 0.23, 0.16),
        new THREE.BoxGeometry(0.06, 0.46, 0.06).translate(-0.78, 0.23, -0.16),
        new THREE.BoxGeometry(0.06, 0.5, 0.06).rotateX(-0.22).translate(-0.78, 0.66, -0.3),
        new THREE.BoxGeometry(0.09, 0.03, 0.42).translate(-0.78, 0.015, 0),
        new THREE.BoxGeometry(0.06, 0.46, 0.06).translate(0.78, 0.23, 0.16),
        new THREE.BoxGeometry(0.06, 0.46, 0.06).translate(0.78, 0.23, -0.16),
        new THREE.BoxGeometry(0.06, 0.5, 0.06).rotateX(-0.22).translate(0.78, 0.66, -0.3),
        new THREE.BoxGeometry(0.09, 0.03, 0.42).translate(0.78, 0.015, 0),
      ],
      false,
    ) ?? new THREE.BoxGeometry(0.07, 0.45, 0.42);
    for (const [geo, mat] of [[seatGeo, woodMat], [legGeo, ironMat]] as Array<[THREE.BufferGeometry, THREE.Material]>) {
      const inst = new THREE.InstancedMesh(geo, mat, benches.length);
      benches.forEach((p, i) => {
        pos.set(p.x, 0.15, p.z);
        e.set(0, p.rotation, 0);
        q.setFromEuler(e);
        scale.set(1, 1, 1);
        m.compose(pos, q, scale);
        inst.setMatrixAt(i, m);
      });
      inst.castShadow = true;
      inst.receiveShadow = true;
      group.add(inst);
    }
  }

  const bins = city.props.filter((p) => p.kind === 'bin');
  if (bins.length) {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2f5d3a, roughness: 0.85 });
    const body = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 0.92, 0.52).translate(0, 0.46, 0), bodyMat, bins.length);
    const lid = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.68, 0.09, 0.58).translate(0, 0.96, 0),
      new THREE.MeshStandardMaterial({ color: 0x22422a, roughness: 0.8 }),
      bins.length,
    );
    bins.forEach((p, i) => {
      pos.set(p.x, 0, p.z);
      e.set(0, p.rotation, 0);
      q.setFromEuler(e);
      scale.set(1, 1, 1);
      m.compose(pos, q, scale);
      body.setMatrixAt(i, m);
      lid.setMatrixAt(i, m);
    });
    body.castShadow = true;
    lid.castShadow = true;
    group.add(body, lid);
  }

  // the fuul cart: a painted wooden box on two wheels, a steel counter with
  // three pots on it, a fabric canopy on a slight fall with a valance, and a
  // bulb hanging over the counter
  const carts = city.props.filter((p) => p.kind === 'cart');
  if (carts.length) {
    const steel = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.45, metalness: 0.55 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x6d4a2a, roughness: 0.9 });
    const fabric = new THREE.MeshStandardMaterial({ color: 0xa8342a, roughness: 0.95, side: THREE.DoubleSide });
    const brass = new THREE.MeshStandardMaterial({ color: 0x8d6b3f, roughness: 0.55, metalness: 0.4 });
    const parts: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }> = [
      { geo: new THREE.BoxGeometry(1.62, 0.85, 1.0).translate(0, 0.63, 0), mat: new THREE.MeshStandardMaterial({ color: 0x1f5f6b, roughness: 0.72 }) },
      { geo: new THREE.BoxGeometry(1.72, 0.09, 1.06).translate(0, 1.09, 0), mat: wood },
      { geo: new THREE.BoxGeometry(1.46, 0.06, 0.9).translate(0, 0.26, 0), mat: wood },
      { geo: new THREE.CylinderGeometry(0.26, 0.26, 0.1, 16).rotateZ(Math.PI / 2).translate(-0.8, 0.26, 0.05), mat: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 }) },
      { geo: new THREE.CylinderGeometry(0.26, 0.26, 0.1, 16).rotateZ(Math.PI / 2).translate(0.8, 0.26, 0.05), mat: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 }) },
      { geo: new THREE.CylinderGeometry(0.07, 0.07, 0.11, 10).rotateZ(Math.PI / 2).translate(-0.8, 0.26, 0.05), mat: steel },
      { geo: new THREE.CylinderGeometry(0.07, 0.07, 0.11, 10).rotateZ(Math.PI / 2).translate(0.8, 0.26, 0.05), mat: steel },
      { geo: new THREE.BoxGeometry(0.05, 1.32, 0.05).translate(-0.86, 1.78, -0.5), mat: steel },
      { geo: new THREE.BoxGeometry(0.05, 1.32, 0.05).translate(0.86, 1.78, -0.5), mat: steel },
      { geo: new THREE.BoxGeometry(0.05, 1.32, 0.05).translate(-0.86, 1.78, 0.5), mat: steel },
      { geo: new THREE.BoxGeometry(0.05, 1.32, 0.05).translate(0.86, 1.78, 0.5), mat: steel },
      // canopy, tilted down toward the customer
      { geo: new THREE.BoxGeometry(2.0, 0.07, 1.34).rotateX(-0.14).translate(0, 2.46, 0), mat: fabric },
      { geo: new THREE.BoxGeometry(2.0, 0.26, 0.05).rotateX(-0.14).translate(0, 2.3, 0.68), mat: fabric },
      { geo: new THREE.BoxGeometry(2.0, 0.26, 0.05).rotateX(-0.14).translate(0, 2.3, -0.68), mat: fabric },
      { geo: new THREE.BoxGeometry(0.05, 0.26, 1.34).rotateX(-0.14).translate(-1.0, 2.3, 0), mat: fabric },
      { geo: new THREE.BoxGeometry(0.05, 0.26, 1.34).rotateX(-0.14).translate(1.0, 2.3, 0), mat: fabric },
      // pots of fuul and ta'meya on the counter
      { geo: new THREE.CylinderGeometry(0.22, 0.19, 0.44, 14).translate(-0.56, 1.36, 0.22), mat: brass },
      { geo: new THREE.CylinderGeometry(0.2, 0.17, 0.38, 14).translate(0.0, 1.33, 0.26), mat: brass },
      { geo: new THREE.CylinderGeometry(0.18, 0.15, 0.32, 14).translate(0.56, 1.3, 0.22), mat: brass },
      // the bulb over the counter
      { geo: new THREE.SphereGeometry(0.09, 10, 8).translate(0, 2.12, 0.1), mat: new THREE.MeshStandardMaterial({ color: 0xfff3d0, emissive: 0xffd489, emissiveIntensity: 1.6, roughness: 0.4 }) },
      { geo: new THREE.CylinderGeometry(0.008, 0.008, 0.28, 4).translate(0, 2.26, 0.1), mat: steel },
    ];
    for (const part of parts) {
      const inst = new THREE.InstancedMesh(part.geo, part.mat, carts.length);
      carts.forEach((p, i) => {
        pos.set(p.x, 0, p.z);
        e.set(0, p.rotation, 0);
        q.setFromEuler(e);
        scale.set(1, 1, 1);
        m.compose(pos, q, scale);
        inst.setMatrixAt(i, m);
      });
      inst.castShadow = true;
      inst.receiveShadow = true;
      group.add(inst);
    }
  }

  // ---- pavement furniture: planters, street trees and hoardings ----------
  // The pavement had poles, the odd bin and the odd bench on a 25-40 m pitch,
  // which left most of the kerb a bare strip of concrete.
  const place = (inst: THREE.InstancedMesh, list: Array<{ x: number; z: number; rotation: number }>, y = 0.15) => {
    list.forEach((p, i) => {
      pos.set(p.x, y, p.z);
      e.set(0, p.rotation, 0);
      q.setFromEuler(e);
      scale.set(1, 1, 1);
      m.compose(pos, q, scale);
      inst.setMatrixAt(i, m);
    });
    inst.castShadow = false;
    inst.receiveShadow = true;
    group.add(inst);
    return inst;
  };

  const planters = city.props.filter((p) => p.kind === 'planter');
  if (planters.length) {
    const concrete = new THREE.MeshStandardMaterial({ color: 0x8a857a, roughness: 0.97 });
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 1 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f7a3a, roughness: 0.92 });
    const trough = new THREE.BoxGeometry(1.66, 0.52, 0.74).translate(0, 0.26, 0);
    const lip = new THREE.BoxGeometry(1.76, 0.09, 0.84).translate(0, 0.5, 0);
    const soil = new THREE.BoxGeometry(1.5, 0.07, 0.58).translate(0, 0.55, 0);
    const shrub = mergeGeometries(
      [
        // low planting, not a ball: a flat core with leaf blades standing out
        // of it, so the planter reads as a plant from across the road
        new THREE.SphereGeometry(0.3, 9, 7).scale(1.5, 0.55, 1.15).translate(0, 0.62, 0),
        new THREE.BoxGeometry(0.05, 0.52, 0.16).rotateZ(0.5).rotateY(0.3).translate(-0.34, 0.92, 0.06),
        new THREE.BoxGeometry(0.05, 0.58, 0.15).rotateZ(-0.42).rotateY(-0.4).translate(0.3, 0.95, -0.05),
        new THREE.BoxGeometry(0.05, 0.46, 0.15).rotateX(0.35).translate(0.06, 0.88, 0.26),
        new THREE.BoxGeometry(0.05, 0.44, 0.14).rotateX(-0.38).translate(-0.1, 0.86, -0.24),
        new THREE.BoxGeometry(0.045, 0.38, 0.13).rotateZ(0.7).translate(0.46, 0.8, 0.14),
      ],
      false,
    ) ?? new THREE.SphereGeometry(0.34, 12, 9).translate(0, 0.86, 0);
    place(new THREE.InstancedMesh(trough, concrete, planters.length), planters);
    place(new THREE.InstancedMesh(lip, concrete, planters.length), planters);
    place(new THREE.InstancedMesh(soil, soilMat, planters.length), planters);
    place(new THREE.InstancedMesh(shrub, leafMat, planters.length), planters);
  }

  const trees = city.props.filter((p) => p.kind === 'tree');
  if (trees.length) {
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x5c4630, roughness: 0.95 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x376b32, roughness: 0.9 });
    const trunk = mergeGeometries(
      [
        new THREE.CylinderGeometry(0.13, 0.2, 2.7, 8).translate(0, 1.35, 0),
        new THREE.CylinderGeometry(0.07, 0.1, 1.0, 6).rotateZ(0.5).translate(-0.24, 2.9, 0),
        new THREE.CylinderGeometry(0.07, 0.1, 1.0, 6).rotateZ(-0.45).translate(0.22, 2.85, 0.1),
      ],
      false,
    ) ?? new THREE.CylinderGeometry(0.16, 0.2, 2.7, 8).translate(0, 1.35, 0);
    const canopy = mergeGeometries(
      [
        // three clumps of different sizes, not one ball: a street tree reads by
        // a broken outline, and the trunk already carries two branches
        new THREE.SphereGeometry(1.15, 9, 7).scale(1.2, 0.95, 1.05).translate(0, 3.95, 0),
        new THREE.SphereGeometry(0.82, 8, 6).translate(-0.8, 3.5, 0.28),
        new THREE.SphereGeometry(0.62, 8, 6).translate(0.72, 3.85, -0.34),
      ],
      false,
    ) ?? new THREE.SphereGeometry(1.25, 12, 10).translate(0, 4.0, 0);
    place(new THREE.InstancedMesh(trunk, barkMat, trees.length), trees);
    place(new THREE.InstancedMesh(canopy, canopyMat, trees.length), trees);
  }

  // hoardings: a steel frame with a printed panel, so the long walls get the
  // shop advertising that a real Cairo pavement is never without
  const boards = city.props.filter((p) => p.kind === 'board');
  if (boards.length) {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x4b5157, roughness: 0.6, metalness: 0.35 });
    const frame = mergeGeometries(
      [
        new THREE.BoxGeometry(0.09, 2.35, 0.09).translate(-0.82, 1.17, 0),
        new THREE.BoxGeometry(0.09, 2.35, 0.09).translate(0.82, 1.17, 0),
        new THREE.BoxGeometry(1.94, 0.07, 0.1).translate(0, 2.4, 0),
        new THREE.BoxGeometry(1.94, 0.07, 0.1).translate(0, 1.42, 0),
        new THREE.BoxGeometry(1.86, 0.98, 0.03).translate(0, 1.91, -0.02),
      ],
      false,
    ) ?? new THREE.BoxGeometry(1.9, 1.0, 0.06).translate(0, 1.91, 0);
    const poster = new THREE.BoxGeometry(1.78, 0.9, 0.05).translate(0, 1.91, 0.02);
    const posterMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, emissive: 0x2a2418, emissiveIntensity: 0.25 });
    place(new THREE.InstancedMesh(frame, steelMat, boards.length), boards);
    const posterMesh = place(new THREE.InstancedMesh(poster, posterMat, boards.length), boards);
    const posterColours = [0xd9c9a8, 0xc0392b, 0x2e6b8a, 0xe0a52b, 0x3f7a3a, 0xe8e2d2];
    const cc = new THREE.Color();
    boards.forEach((p, i) => {
      cc.setHex(posterColours[Math.abs(Math.round(p.x * 0.5 + p.z * 0.5)) % posterColours.length]);
      posterMesh.setColorAt(i, cc);
    });
    if (posterMesh.instanceColor) posterMesh.instanceColor.needsUpdate = true;
  }

  // dev hook: how many props of each kind the generator placed
  (globalThis as unknown as { __PROPS__?: Record<string, number> }).__PROPS__ = city.props.reduce(
    (acc, p) => ((acc[p.kind] = (acc[p.kind] ?? 0) + 1), acc),
    {} as Record<string, number>,
  );

  const triangles =
    city.roads.length * 2 + city.buildings.length * 12 + palms.length * 24 + kiosks.length * 12 + planters.length * 16 + trees.length * 20 + boards.length * 12;

  return { group, colliders, triangleCount: triangles, styleMeshes, detail };
}
