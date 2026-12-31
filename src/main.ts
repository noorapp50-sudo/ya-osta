import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { CLASSIC_TAXI } from './physics/spec';
import { RaycastVehicle } from './physics/vehicle';
import { TestTrack } from './world/track';
import { generateCity } from './world/city/generator';
import { createPedestrians } from './world/city/pedestrians';
import { createTraffic, modelFleet } from './world/city/traffic';
import { createFuel } from './game/fuel';
import { createDamage, repairCost } from './game/damage';
import { createGarage } from './world/garage';
import { createCheckpoint } from './world/checkpoint';
import { createStation } from './world/station';
import { createSignals } from './world/city/lights';
import { createFareSystem } from './game/fare';
import { buildCity, type CityVisual } from './world/city/build';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createTaxi, type TaxiVisual } from './vehicles/taxi';
import { CameraRig } from './cameras/rig';
import { EngineAudio } from './audio/engine';
import { InputManager } from './core/input';
import { GameLoop } from './core/loop';
import { Hud, wireTouchControls } from './ui/hud';
import { Minimap } from './ui/minimap';
import { createHero } from './characters/hero';
import { HeroController } from './characters/controller';
import { HomeBuilding, HOME_BUILDING_FLOOR, HOME_FLOOR_HEIGHT } from './world/home';
import { runSelfTest } from './dev/selftest';

const DEFAULT_START = { x: 0, y: 0.75, z: 0 };

function setProgress(percent: number, text: string): void {
  const bar = document.getElementById('loading-bar');
  const label = document.getElementById('loading-text');
  if (bar) bar.style.width = `${percent}%`;
  if (label) label.textContent = text;
}

function buildSky(scene: THREE.Scene): THREE.Mesh {
  const skyGeo = new THREE.SphereGeometry(1800, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x3d84c4) },
      horizonColor: { value: new THREE.Color(0xc9d6de) },
      sunColor: { value: new THREE.Color(0xfff0c4) },
      sunDirection: { value: new THREE.Vector3(0.62, 0.34, -0.71).normalize() },
      moonDirection: { value: new THREE.Vector3(-0.62, -0.34, 0.71).normalize() },
      nightMix: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 sunColor;
      uniform vec3 sunDirection;
      uniform vec3 moonDirection;
      uniform float nightMix;
      varying vec3 vWorldPosition;
      float hash(vec3 p) {
        return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      }
      void main() {
        vec3 dir = normalize(vWorldPosition);
        // the blue has to reach down near the horizon, or the whole sky
        // reads as a brown haze above the rooftops
        float h = clamp(dir.y * 2.6 + 0.06, 0.0, 1.0);
        vec3 col = mix(horizonColor, topColor, pow(h, 0.42));
        // the sun lives in the sky shader and is measured as an angle from
        // the sun direction, so the disc is always a circle: a warm haze, a
        // corona and a soft-edged disc instead of a flat white blob
        float ang = acos(clamp(dot(dir, sunDirection), -1.0, 1.0));
        col += sunColor * exp(-ang * 2.6) * 0.30;
        col += vec3(1.0, 0.84, 0.58) * exp(-ang * 13.0) * 0.55;
        float disc = smoothstep(0.030, 0.014, ang);
        col = mix(col, vec3(1.0, 0.955, 0.88), disc * 0.92 * (1.0 - nightMix));
        // stars: a hashed grid of points above the horizon, fading in at dusk
        if (nightMix > 0.01) {
          // a star is a point inside its cell, not the whole cell: without the
          // falloff the sky is covered in white squares
          vec3 sp = dir * 260.0;
          vec3 cell = floor(sp);
          vec3 f = fract(sp) - 0.5;
          float s = step(0.993, hash(cell));
          float twinkle = 0.55 + 0.45 * hash(cell + 3.7);
          float dotMask = smoothstep(0.10, 0.0, dot(f, f));
          col += vec3(0.95, 0.97, 1.0) * s * dotMask * twinkle * 2.2 * nightMix * smoothstep(0.0, 0.22, dir.y);
        }
        // the moon rides opposite the sun, with a pale halo
        float mang = acos(clamp(dot(dir, moonDirection), -1.0, 1.0));
        float mdisc = smoothstep(0.042, 0.030, mang);
        col = mix(col, vec3(1.0, 0.99, 0.94), mdisc * nightMix);
        col += vec3(0.62, 0.70, 0.95) * exp(-mang * 6.0) * 0.30 * nightMix;
        // 8-bit output over a slow gradient bands: a sub-LSB dither removes it
        float dither = (hash(vec3(gl_FragCoord.xy, 7.0)) - 0.5) * (1.0 / 200.0);
        gl_FragColor = vec4(col + dither, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);
  return sky;
}

function syncTaxi(taxi: TaxiVisual, vehicle: RaycastVehicle): void {
  const t = vehicle.body.translation();
  const r = vehicle.body.rotation();
  taxi.root.position.set(t.x, t.y, t.z);
  taxi.root.quaternion.set(r.x, r.y, r.z, r.w);

  const spec = vehicle.spec.wheel;
  const layout = [
    { x: -spec.halfTrack, z: spec.frontZ },
    { x: spec.halfTrack, z: spec.frontZ },
    { x: -spec.halfTrack, z: spec.rearZ },
    { x: spec.halfTrack, z: spec.rearZ },
  ];
  const wheels = vehicle.wheels;
  for (let i = 0; i < taxi.wheels.length; i++) {
    const w = taxi.wheels[i];
    const layoutWheel = layout[i];
    const ws = wheels[i];
    w.position.set(layoutWheel.x, -0.05 - ws.suspensionLength, layoutWheel.z);
    w.rotation.set(ws.spin, ws.steerAngle, 0);
  }

  const steeringAngle = wheels[0]?.steerAngle ?? 0;
  taxi.steeringWheel.rotation.z = -steeringAngle * 9;

  const v = vehicle.body.linvel();
  const av = vehicle.body.angvel();
  const speed = Math.hypot(v.x, v.z);
  const lateralAccel = speed * av.y;
  taxi.applyBodyRoll(lateralAccel);

  const braking = vehicle.body.linvel().z !== 0 && Math.abs(vehicle.acceleration) < -0.5;
  taxi.setBraking(braking);
}


// The taxi is a real modelled asset (assets/blender/build_taxi.py). The primitive
// taxi still owns physics, cockpit and door logic, so the modelled shell simply
// replaces the visible geometry: body panels and wheels are swapped in, and the
// light materials are re-bound so braking and indicators still work.
function loadTaxiModel(taxi: TaxiVisual): void {
  const loader = new GLTFLoader();
  loader.load(
    `${import.meta.env.BASE_URL}assets/vehicles/taxi.glb?v=7`,
    (gltf) => {
      const model = gltf.scene;
      model.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            const std = m as THREE.MeshStandardMaterial;
            if (std.name === 'glass') {
              // Dark tinted glass. High roughness and no metal keeps the sun from
              // turning the whole greenhouse into a white specular sheet.
              std.transparent = true;
              std.opacity = 0.55;
              // a little gloss and a real reflection: the screen used to read
              // as a flat black panel because it had no specular at all
              std.roughness = 0.22;
              std.metalness = 0.12;
              std.color.setHex(0x1e2a31);
              std.envMapIntensity = 0.7;
              std.side = THREE.DoubleSide;
              std.depthWrite = false;
            }
            if (std.name === 'body_cream') {
              std.metalness = 0.15;
              std.roughness = 0.32;
            }
          }
        }
      });

      // Wheels: main.ts drives them by absolute position inside taxi.root.
      const wheelOrder = ['wheel_fr', 'wheel_fl', 'wheel_rr', 'wheel_rl'];
      const wheels = wheelOrder.map((n) => model.getObjectByName(n)).filter(Boolean) as THREE.Object3D[];
      for (const w of wheels) {
        w.removeFromParent();
        taxi.root.add(w);
      }
      if (wheels.length === 4) taxi.wheels.splice(0, taxi.wheels.length, ...(wheels as THREE.Group[]));

      // Doors: hinge objects, front edge, panel extends toward -Z.
      const doorOrder = ['door_fr', 'door_fl', 'door_rr', 'door_rl'];
      const doors = doorOrder.map((n) => model.getObjectByName(n)).filter(Boolean) as THREE.Group[];
      // Doors stay inside the model: their hinge offsets are in the model's own
      // space, so re-parenting them to the shell lifts them above the body.
      if (doors.length === 4) taxi.doors.splice(0, taxi.doors.length, ...doors);

      const steer = model.getObjectByName('steering_wheel');
      if (steer) taxi.steeringWheel = steer;

      // Hide the primitive shell (its interior parts too - the model has its own).
      for (const child of [...taxi.shell.children]) child.visible = false;

      const tailMats = new Set<THREE.MeshStandardMaterial>();
      const amberMats = new Set<THREE.MeshStandardMaterial>();
      model.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const m = mesh.material as THREE.MeshStandardMaterial;
        if (!m) return;
        if (m.name === 'taillight') tailMats.add(m);
        if (m.name === 'amber') amberMats.add(m);
      });
      if (tailMats.size) {
        taxi.setBraking = (braking: boolean) => {
          for (const m of tailMats) m.emissiveIntensity = braking ? 2.6 : 0.6;
        };
      }
      if (amberMats.size) {
        taxi.setIndicators = (side: 'none' | 'left' | 'right') => {
          for (const m of amberMats) m.emissiveIntensity = side === 'none' ? 0.35 : 2.0;
        };
      }

      // The modelled body is built around its own ground plane; the primitive taxi
      // keeps the chassis origin where the physics body sits, so drop the model to
      // put its wheel arches on the wheels main.ts positions.
      model.position.y = -0.64;
      // the modelled body reads as a limousine beside the physics box: pull the
      // rear in and drop the roof line a touch so it sits like a 90s saloon
      // the taxi read small against the carriageway: 8% up on the plan, with
      // the same slight squash that fixed the limousine proportions
      model.scale.set(1.08, 1.05, 1.0);
      taxi.shell.add(model);
      (window as unknown as { __TAXIMODEL__: unknown }).__TAXIMODEL__ = model;
    },
    undefined,
    (err) => console.warn('taxi model failed to load', err),
  );
}

/** Distance from a point to the nearest street, plus the direction to it. */
function nearestRoad(
  city: import('./world/city/generator').City,
  pos: { x: number; z: number },
): { dist: number; width: number; nx: number; nz: number } {
  let best = { dist: Infinity, width: 10, nx: 0, nz: 1 };
  for (const road of city.roads) {
    const a = city.intersections[road.a];
    const b = city.intersections[road.b];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz || 1;
    let t = ((pos.x - a.x) * dx + (pos.z - a.z) * dz) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = a.x + dx * t;
    const pz = a.z + dz * t;
    const dist = Math.hypot(pos.x - px, pos.z - pz);
    if (dist < best.dist) {
      const inv = dist > 0.001 ? 1 / dist : 0;
      best = { dist, width: road.width, nx: (px - pos.x) * inv, nz: (pz - pos.z) * inv };
    }
  }
  return best;
}

async function boot(): Promise<void> {
  setProgress(8, 'تجهيز محرك الفيزياء…');
  await RAPIER.init();

  const canvasHost = document.getElementById('app');
  if (!canvasHost) throw new Error('missing #app');

  // ?lowres=1 renders at half resolution with no shadows: for a machine with no
  // GPU (a screenshot box, a weak phone) where a full frame takes too long
  const LOWRES = new URLSearchParams(window.location.search).get('lowres') === '1';
  // ?shot=1 keeps the full resolution - deliverable screenshots have to be
  // sharp - but makes the shadow map cheap enough that the page still answers
  const SHOT = new URLSearchParams(window.location.search).get('shot') === '1';
  const renderer = new THREE.WebGLRenderer({ antialias: !LOWRES, powerPreference: 'high-performance' });
  const coarse = matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(LOWRES ? 0.5 : Math.min(window.devicePixelRatio, coarse ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = !LOWRES;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  canvasHost.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  // a lighter haze: the far blocks have to stay readable as buildings
  scene.fog = new THREE.FogExp2(0xc9d6de, 0.00016);
  const sky = buildSky(scene);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.06).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 2500);

  const params = new URLSearchParams(window.location.search);

  // ?far=<metres> pulls the far plane in and thickens the haze to match: on a
  // machine with no GPU it drops most of the city out of the frame. Debug only.
  const farParam = Number(params.get('far') ?? '');
  if (Number.isFinite(farParam) && farParam >= 80) {
    camera.far = farParam;
    camera.updateProjectionMatrix();
    if (scene.fog instanceof THREE.FogExp2) scene.fog.density = 2.4 / farParam;
    sky.scale.setScalar((farParam * 0.92) / 1800);
    sky.frustumCulled = false;
  }

  const worldName = params.get('world') ?? 'city';
  const seed = params.get('seed') ?? 'bahar-noor';

  setProgress(22, worldName === 'city' ? 'بناء مدينة بحر النور…' : 'بناء الميدان…');
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;

  let start = { ...DEFAULT_START };
  let minimap: Minimap | null = null;
  let home: HomeBuilding | null = null;
  let cityVisual: CityVisual | null = null;
  let cityVisualDetail: import('./world/city/build').DetailMesh[] = [];
  let pedestrians: import('./world/city/pedestrians').PedestrianField | null = null;
  let traffic: import('./world/city/traffic').TrafficField | null = null;
  let fuel: ReturnType<typeof createFuel> | null = null;
  let station: ReturnType<typeof createStation> | null = null;
  const damage = createDamage();
  let garage: ReturnType<typeof createGarage> | null = null;
  let checkpoint: ReturnType<typeof createCheckpoint> | null = null;
  let radarCooldown = 0;
  let healthFillEl: HTMLElement | null = null;
  let healthTextEl: HTMLElement | null = null;
  let flashFor = 0;
  let flashText = '';
  let signals: import('./world/city/lights').SignalField | null = null;
  let fare: import('./game/fare').FareSystem | null = null;
  let farePrompt = '';
  let lastPlanarSpeed = 0;
  const lastPos = { x: 0, z: 0 };
  /** distance from a point to the segment the cab swept since the last frame */
  const segmentDistance = (px: number, pz: number): number => {
    const ax = lastPos.x;
    const az = lastPos.z;
    const bx = vehicle.body.translation().x;
    const bz = vehicle.body.translation().z;
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz;
    const t = len2 > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2)) : 0;
    return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
  };
  let harshCount = 0;
  let boardShot = 0;
  let boardShotAt: { x: number; z: number } | null = null;
  // debug: ?boardcut=8 stretches the boarding shot so a throttled test tab can
  // actually catch it in a screenshot
  const POSE_BOARD = params.get('pose') === 'board';
  const BOARD_CUT = Number(params.get('boardcut') ?? '') || (POSE_BOARD ? 30 : 1.6);
  let cityBuildings: import('./world/city/generator').BuildingSpec[] = [];
  let cityCell = 150;
  let citySize = 0;
  if (worldName === 'track') {
    const track = new TestTrack(scene, world);
    void track;
  } else {
    const city = generateCity({ seed });
    cityBuildings = city.buildings;
    cityCell = city.cell;
    citySize = city.size;
    // keep the block around the hero's home clear so the building fits
    const homePos = new THREE.Vector3(city.spawn.x + 16, 0, city.spawn.z + 16);
    city.buildings = city.buildings.filter(
      (b) => Math.hypot(b.x - homePos.x, b.z - homePos.z) > 24,
    );
    // a petrol station on the corner: clear the lots it needs first.
    // Clearance is measured to the building FOOTPRINT, not its centre: a 30 m
    // block whose centre is 20 m away still leans over the forecourt and fills
    // the sky behind it, which is what made the station read as a brown wall.
    const stationPos = { x: city.spawn.x + 48, z: city.spawn.z + 24 };
    const clearAround = (pos: { x: number; z: number }, gap: number) => {
      city.buildings = city.buildings.filter(
        (b) => Math.hypot(b.x - pos.x, b.z - pos.z) - Math.hypot(b.width, b.depth) / 2 > gap,
      );
    };
    // the frontage sits on the nearest street, not in the middle of a block:
    // a forecourt in a paved square reads as an empty car park, not a petrol
    // station on a road, so the building is snapped to the kerb line and the
    // last few metres out to it are laid as asphalt
    const GAP_TO_KERB = 3;
    const snapToRoad = (pos: { x: number; z: number }, frontageHalf: number) => {
      const road = nearestRoad(city, pos);
      const out = road.width / 2 + frontageHalf + GAP_TO_KERB;
      return {
        x: pos.x + road.nx * out,
        z: pos.z + road.nz * out,
        rotation: Math.atan2(road.nx, road.nz),
        apron: GAP_TO_KERB,
      };
    };
    const stationFront = snapToRoad(stationPos, 6.5);
    stationPos.x = stationFront.x;
    stationPos.z = stationFront.z;
    clearAround(stationPos, 14);
    station = createStation(stationPos.x, stationPos.z, stationFront.rotation, stationFront.apron);
    scene.add(station.group);
    fuel = createFuel();
    // the workshop sits on the opposite corner of the same block, with the same
    // footprint-aware clearance so the sky stays open where the player parks
    const garagePos = { x: city.spawn.x - 46, z: city.spawn.z + 22 };
    const garageFront = snapToRoad(garagePos, 5.5);
    garagePos.x = garageFront.x;
    garagePos.z = garageFront.z;
    clearAround(garagePos, 14);
    garage = createGarage(garagePos.x, garagePos.z, garageFront.rotation, garageFront.apron);
    scene.add(garage.group);
    // a police checkpoint on the avenue a couple of blocks from home
    if (city.intersections.length > 0) {
      const want = { x: city.spawn.x + city.cell * 1.1, z: city.spawn.z + city.cell * 2.2 };
      let best = city.intersections[0];
      for (const it of city.intersections) {
        if (Math.hypot(it.x - want.x, it.z - want.z) < Math.hypot(best.x - want.x, best.z - want.z)) {
          best = it;
        }
      }
      checkpoint = createCheckpoint(best.x, best.z, 0);
      scene.add(checkpoint.group);
    }
    // the detailed GLB tier instanced buildings from this list, so it has to be
    // captured AFTER the clearance filters above, not before them: a snapshot
    // taken earlier still contained the buildings removed around the station
    cityBuildings = city.buildings;
    healthFillEl = document.getElementById('hud-health-fill');
    healthTextEl = document.getElementById('hud-health-text');
    const built = buildCity(city, world);
    cityVisual = built;
    cityVisualDetail = built.detail;
    scene.add(built.group);
    pedestrians = createPedestrians(city);
    scene.add(pedestrians.group);
    // the fleet is modelled, not boxed: one glb per kind, tinted per car
    const fleetLoader = new GLTFLoader();
    const carGltf = await fleetLoader
      .loadAsync(`${import.meta.env.BASE_URL}assets/vehicles/car.glb?v=1`)
      .catch(() => null);
    // a car on the bay floor of the workshop, nose in, so the open shutter shows
    // a workshop at work instead of an empty box
    // A parked car is a static prop, so it goes through modelFleet and costs ten
    // draw calls for the whole row instead of one call per part per car: five
    // cloned glbs were 345 calls on their own.
    const parkCar = (
      parent: THREE.Object3D,
      spots: Array<{ x: number; y: number; z: number; yaw: number }>,
      colours: number[],
    ): void => {
      if (!carGltf) return;
      const parts = modelFleet(carGltf.scene, spots.length);
      const mtx = new THREE.Matrix4();
      const qq = new THREE.Quaternion();
      const up = new THREE.Vector3(0, 1, 0);
      const pos = new THREE.Vector3();
      const one = new THREE.Vector3(1, 1, 1);
      const col = new THREE.Color();
      spots.forEach((sp, i) => {
        qq.setFromAxisAngle(up, sp.yaw);
        pos.set(sp.x, sp.y, sp.z);
        mtx.compose(pos, qq, one);
        col.setHex(colours[i % colours.length]);
        for (const part of parts) {
          part.setMatrixAt(i, mtx);
          if (part.userData.tint) part.setColorAt(i, col);
        }
      });
      for (const part of parts) {
        part.instanceMatrix.needsUpdate = true;
        if (part.instanceColor) part.instanceColor.needsUpdate = true;
        part.castShadow = true;
        part.receiveShadow = true;
        part.frustumCulled = false;
        parent.add(part);
      }
    };
    if (carGltf && garage) {
      parkCar(garage.group, [{ x: -1.6, y: 0.16, z: 0.3, yaw: Math.PI / 2 }], [0x9aa6ad]);
    }
    // parked cars along the kerb either side of the station, so the frontage
    // does not read as an empty lot
    if (carGltf && station) {
      const rot = station.group.rotation.y;
      const fx = Math.sin(rot);
      const fz = Math.cos(rot);
      const sx = -fz;
      const sz = fx;
      const yaw = Math.atan2(sx, sz);
      const sx0 = station.x;
      const sz0 = station.z;
      const spots = [-30, -22, 24, 32].map((off) => ({
        x: sx0 + fx * 5 + sx * off,
        y: 0.02,
        z: sz0 + fz * 5 + sz * off,
        yaw: yaw + (off % 2 === 0 ? 0 : Math.PI),
      }));
      parkCar(scene, spots, [0xe6e6e2, 0x9fb7c9, 0x7a2f28, 0x3f4a52]);
    }
    traffic = createTraffic(city, {
      saloon: carGltf?.scene ?? null,
      // the van glb reads as a plain box with one window band from the
      // pavement; the procedural microbus has mullions, a livery stripe and
      // wheel arches
      microbus: null,
      // the truck glb read as one plain box from the pavement; the procedural
      // truck in traffic.ts has a cab, glass and a bed with rails
      truck: null,
    });
    scene.add(traffic.group);
    (window as unknown as { __TRAFFIC__: unknown }).__TRAFFIC__ = traffic;
    signals = createSignals(city, new THREE.Vector3(city.spawn.x, 0, city.spawn.z));
    scene.add(signals.group);
    fare = createFareSystem(city, city.spawn);
    scene.add(fare.group);
    if (POSE_BOARD) fare.debugPlaceAt(city.spawn.x + 2.6, city.spawn.z + 1.4);
    const chatterParam = Number(params.get('chatter') ?? '');
    if (Number.isFinite(chatterParam) && params.get('chatter')) fare.debugChatter(chatterParam);
    start = { x: city.spawn.x, y: 0.75, z: city.spawn.z };
    minimap = new Minimap(city);
    home = new HomeBuilding(scene, world, homePos);
    (window as unknown as { __CITY__: unknown }).__CITY__ = {
      seed: city.seed,
      buildings: city.buildings.length,
      roads: city.roads.length,
      intersections: city.intersections.length,
      triangles: built.triangleCount,
    };
  }

  const sun = new THREE.DirectionalLight(0xffe9c2, 3.4);
  sun.position.set(80, 52, -58);
  sun.castShadow = !LOWRES;
  sun.shadow.mapSize.set(coarse || SHOT ? 1024 : 2048, coarse || SHOT ? 1024 : 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = SHOT ? 90 : 140;
  sun.shadow.camera.left = -46;
  sun.shadow.camera.right = 46;
  sun.shadow.camera.top = 46;
  sun.shadow.camera.bottom = -46;
  sun.shadow.bias = -0.0008;
  scene.add(sun);
  scene.add(sun.target);

  // a warm ground bounce was painting every shaded wall brown: lighter and
  // stronger so a facade in shadow still reads as a building
  const hemi = new THREE.HemisphereLight(0xbcd4ec, 0xcfc3ae, 0.9);
  scene.add(hemi);

  // ---- day and night -----------------------------------------------------
  // One full day is 40 real minutes: long enough that the light moves while
  // you drive, short enough that a session sees dusk. ?t=<0..1> freezes the
  // clock (0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset) so a
  // screenshot can be taken at a chosen hour; ?day=<seconds> changes the pace.
  const dayParam = Number(params.get('day') ?? '');
  const DAY_SECONDS = Number.isFinite(dayParam) && dayParam > 30 ? dayParam : 2400;
  const tParam = params.get('t');
  const FIXED_T = tParam === null ? null : ((Number(tParam) % 1) + 1) % 1;
  let dayClock = 0.40 * DAY_SECONDS;

  // two drifting cloud sheets, so the sky is not a flat gradient
  const cloudTex = (() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d');
    if (!g) return new THREE.Texture();
    g.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const r = 12 + Math.random() * 34;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `rgba(255,255,255,${0.06 + Math.random() * 0.1})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  })();
  const clouds: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: cloudTex,
      transparent: true,
      depthWrite: false,
      opacity: i === 0 ? 0.55 : 0.4,
      color: 0xffffff,
      side: THREE.DoubleSide,
      fog: false,
    });
    const geo = new THREE.PlaneGeometry(4200, 4200);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = i === 0 ? 320 : 430;
    mesh.renderOrder = -0.5;
    mesh.frustumCulled = false;
    scene.add(mesh);
    clouds.push(mesh);
  }

  // Street lighting: a handful of real point lights that follow the nearest
  // lamp heads, so night has pools of light and shadow instead of a flat grey
  // wash. Six is enough for the street you are on and costs little.
  const lampField = (window as unknown as {
    __LAMPS__?: { poles: Array<{ x: number; z: number; r: number }>; material: THREE.MeshStandardMaterial };
  }).__LAMPS__;
  // a phone gets fewer: each point light is a per-fragment cost on every
  // surface in the scene, and forward rendering pays it everywhere
  const LAMP_LIGHT_COUNT = coarse ? 3 : 6;
  const lampLights: THREE.PointLight[] = [];
  for (let i = 0; i < LAMP_LIGHT_COUNT; i++) {
    const light = new THREE.PointLight(0xffcf92, 0, 22, 2);
    light.castShadow = false;
    scene.add(light);
    lampLights.push(light);
  }
  const nearestLamps = (focus: THREE.Vector3, out: Array<{ x: number; z: number; r: number }>): void => {
    out.length = 0;
    if (!lampField) return;
    const poles = lampField.poles;
    for (let i = 0; i < poles.length; i++) {
      const p = poles[i];
      const d = (p.x - focus.x) * (p.x - focus.x) + (p.z - focus.z) * (p.z - focus.z);
      if (d > 60 * 60) continue;
      out.push(p);
      if (out.length >= 48) break;
    }
    out.sort((a, b) => {
      const da = (a.x - focus.x) ** 2 + (a.z - focus.z) ** 2;
      const db = (b.x - focus.x) ** 2 + (b.z - focus.z) ** 2;
      return da - db;
    });
    if (out.length > lampLights.length) out.length = lampLights.length;
  };
  const lampPick: Array<{ x: number; z: number; r: number }> = [];

  const skyUniforms = (sky.material as THREE.ShaderMaterial).uniforms;
  const sunDir = new THREE.Vector3(0.62, 0.34, -0.71).normalize();
  const moonDir = new THREE.Vector3();
  const dayTop = new THREE.Color(0x3d84c4);
  const nightTop = new THREE.Color(0x0a1226);
  const dayHorizon = new THREE.Color(0xc9d6de);
  const nightHorizon = new THREE.Color(0x18202e);
  const duskHorizon = new THREE.Color(0xd08a58);
  const daySun = new THREE.Color(0xffe9c2);
  const duskSun = new THREE.Color(0xff8a3c);
  const tmpColour = new THREE.Color();
  const tmpColour2 = new THREE.Color();
  let timeOfDay = 0.4;

  const updateDayNight = (dt: number, focus: THREE.Vector3): void => {
    if (FIXED_T === null) dayClock = (dayClock + dt) % DAY_SECONDS;
    const t = FIXED_T ?? dayClock / DAY_SECONDS;
    timeOfDay = t;
    const ang = (t - 0.25) * Math.PI * 2;
    sunDir.set(Math.cos(ang) * 0.92, Math.sin(ang), -0.38).normalize();
    moonDir.copy(sunDir).negate();
    const elev = sunDir.y;
    // 0 deep night, 1 full day, with a warm band in between
    const day = THREE.MathUtils.smoothstep(elev, -0.06, 0.22);
    // how close the sun is to the horizon: the golden hour and the afterglow
    const dusk = Math.exp(-Math.pow((elev - 0.02) / 0.17, 2));
    const golden = Math.exp(-Math.pow((elev - 0.18) / 0.14, 2));
    const night = 1 - day;

    skyUniforms.sunDirection.value.copy(sunDir);
    skyUniforms.moonDirection.value.copy(moonDir);
    skyUniforms.nightMix.value = night;
    // lit windows: the facade's night mask turns on as the sun goes down, so a
    // street at night is a hundred small warm rooms instead of a black slab
    if (cityVisual) {
      for (const key of Object.keys(cityVisual.styleMeshes)) {
        const mesh = cityVisual.styleMeshes[Number(key)];
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (!mat.emissiveMap) continue;
        mat.emissive.setHex(0xffc98a);
        mat.emissiveIntensity = night * 0.7;
      }
    }
    // A real sunset is a band, not a wash: orange at the horizon, purple
    // overhead, and the blue only comes back once the sun is well up.
    (skyUniforms.topColor.value as THREE.Color)
      .copy(nightTop)
      .lerp(new THREE.Color(0x241f4a), dusk * 0.85)
      .lerp(dayTop, day * 0.92);
    (skyUniforms.horizonColor.value as THREE.Color)
      .copy(nightHorizon)
      .lerp(dayHorizon, day)
      .lerp(duskHorizon, Math.min(1, dusk * 1.1));
    (skyUniforms.sunColor.value as THREE.Color)
      .copy(daySun)
      .lerp(duskSun, Math.max(dusk, golden * 0.5));

    // the sun's light: warm and strong at noon, orange and low at dusk, a
    // cold rim from the moon at night
    const sunUp = Math.max(0, elev);
    // a low sun is orange and still strong: that is what makes long shadows
    // and a warm wall in the morning
    const lightColour = tmpColour
      .setHex(0xff6a26)
      .lerp(new THREE.Color(0xffb56b), Math.min(1, golden * 1.2))
      .lerp(daySun, Math.max(0, Math.min(1, (sunUp - 0.2) / 0.45)));
    if (day > 0.02) {
      sun.color.copy(lightColour);
      sun.intensity = 3.6 * Math.pow(Math.max(0.05, sunUp), 0.45) * (0.55 + 0.45 * day);
      sun.position.set(focus.x + sunDir.x * 110, focus.y + sunDir.y * 110, focus.z + sunDir.z * 110);
    } else {
      sun.color.setHex(0x9fb4d8);
      sun.intensity = 0.15 * night;
      sun.position.set(focus.x + moonDir.x * 110, focus.y + moonDir.y * 110, focus.z + moonDir.z * 110);
    }
    sun.target.position.copy(focus);
    sun.target.updateMatrixWorld();

    // at night the ambient has to drop away, or the walls stay as bright as
    // noon and the lamps have nothing to do
    hemi.intensity = 0.04 + day * 0.64;
    // the room environment is a constant fill light: at full strength it kept
    // every wall as bright as noon, so night never arrived on the facades
    scene.environmentIntensity = 0.1 + day * 0.45;
    const pools = (window as unknown as { __POOLS__?: THREE.MeshBasicMaterial }).__POOLS__;
    if (pools) pools.opacity = night * 0.85;
    const shopPools = (window as unknown as { __SHOPPOOLS__?: THREE.MeshBasicMaterial }).__SHOPPOOLS__;
    if (shopPools) shopPools.opacity = night * 0.7;
    // pedestrians are not silhouettes: a little self-lit body keeps them
    // readable on a dark pavement
    if (pedestrians) {
      for (const mesh of pedestrians.group.children) {
        const m2 = (mesh as THREE.InstancedMesh).material as THREE.MeshStandardMaterial | undefined;
        if (!m2 || !m2.emissive) continue;
        m2.emissive.setHex(0x2f353d);
        m2.emissiveIntensity = night * 0.85;
      }
    }
    (hemi.color as THREE.Color).copy(tmpColour2.setHex(0x121a2e)).lerp(new THREE.Color(0xbcd4ec), day);
    (hemi.groundColor as THREE.Color).copy(new THREE.Color(0x0d1016)).lerp(new THREE.Color(0xcfc3ae), day);

    // the lamps come on as the sun goes down
    const lampOn = Math.max(0, Math.min(1, (0.12 - elev) / 0.2));
    if (lampField) lampField.material.emissiveIntensity = 0.05 + lampOn * 1.9;
    if (lampOn > 0.01) {
      nearestLamps(focus, lampPick);
      for (let i = 0; i < lampLights.length; i++) {
        const p = lampPick[i];
        if (!p) {
          lampLights[i].intensity = 0;
          continue;
        }
        lampLights[i].position.set(p.x + Math.sin(p.r) * 1.45, 6.6, p.z + Math.cos(p.r) * 1.45);
        lampLights[i].intensity = lampOn * 90;
      }
    } else {
      for (const light of lampLights) light.intensity = 0;
    }

    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(nightHorizon).lerp(dayHorizon, day).lerp(duskHorizon, dusk * 0.6);
    }
    renderer.toneMappingExposure = 0.92 - night * 0.1;

    for (let i = 0; i < clouds.length; i++) {
      const mesh = clouds[i];
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.color.copy(new THREE.Color(0x39435c)).lerp(new THREE.Color(0xffffff), day).lerp(new THREE.Color(0xffb07a), dusk * 0.5);
      mesh.position.x = focus.x + ((dayClock * (i === 0 ? 1.6 : 2.4)) % 900) - 450;
      mesh.position.z = focus.z + ((dayClock * (i === 0 ? 0.9 : 1.4)) % 900) - 450;
      mat.opacity = (i === 0 ? 0.5 : 0.34) * (0.35 + 0.65 * day);
    }
  };
  (window as unknown as { __DAY__: unknown }).__DAY__ = {
    get timeOfDay() {
      return timeOfDay;
    },
    set(t: number) {
      dayClock = (((t % 1) + 1) % 1) * DAY_SECONDS;
    },
  };


  let buildingLod: ((dt: number) => void) | null = null;
  // The detailed building model has windows on its facade and blank plaster on
  // its sides, so a neighbour seen from the side is a cream slab across a
  // quarter of the frame. The textured box tier carries windows on every face,
  // so it draws the whole city until the model gets side facades.
  const USE_DETAIL_BUILDINGS = false;
  if (cityVisual && USE_DETAIL_BUILDINGS) {
    const loader = new GLTFLoader();
    loader.load(
      `${import.meta.env.BASE_URL}assets/buildings/residential.glb?v=9`,
      (gltf) => {
        // Bake each part's node transform into its geometry: instancing uses the
        // geometry alone, so a dropped node offset would leave parts at the origin.
        gltf.scene.updateMatrixWorld(true);
        const meshes: THREE.Mesh[] = [];
        gltf.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          // the model's shop awnings are double-sided flaps that stick out from
          // the facade; scaled by the building's depth they fly 20 m out over
          // the road as a green sheet across the sky, so they are dropped
          const mat0 = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
          if (mat0 && (mat0 as THREE.Material).side === THREE.DoubleSide) return;
          const baked = mesh.geometry.clone();
          baked.applyMatrix4(mesh.matrixWorld);
          const copy = mesh.clone() as THREE.Mesh;
          copy.geometry = baked;
          meshes.push(copy);
        });
        const specs = cityBuildings;
        if (!specs.length) return;
        // Level of detail: the detailed model is instanced only for the buildings
        // nearest the camera. Those same buildings are dropped from the textured
        // box tier, so the two tiers never overlap and nothing is drawn twice.
        const CAP = 40;
        const NEAR = 170;
        const styleMeshes = cityVisual?.styleMeshes ?? {};
        const boxColour = new THREE.Color();
        const insts: THREE.InstancedMesh[] = [];
        for (const mesh of meshes) {
          const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, CAP);
          inst.castShadow = true;
          inst.receiveShadow = true;
          inst.frustumCulled = false;
          inst.count = 0;
          scene.add(inst);
          insts.push(inst);
        }
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const pos = new THREE.Vector3();
        const scale = new THREE.Vector3();
        const up = new THREE.Vector3(0, 1, 0);
        // gentle per-building tints: sand, cream, pale ochre, faded pink, grey
        const tints = [0xf3e6cf, 0xe8dcc4, 0xdfc9a8, 0xe6d3c9, 0xdcdcd6].map((c) => new THREE.Color(c));
        const picked: typeof specs = [];
        let acc = 1;
        buildingLod = (dt: number) => {
          acc += dt;
          if (acc < 0.3) return;
          acc = 0;
          const cx = camera.position.x;
          const cz = camera.position.z;
          picked.length = 0;
          for (const spec of specs) {
            const dx = spec.x - cx;
            const dz = spec.z - cz;
            if (dx * dx + dz * dz >= NEAR * NEAR) continue;
            // the detailed model's side walls are blank; next to a forecourt or
            // a workshop that blank slab is the whole view, so those stay on the
            // textured box tier, which carries windows on every face
            if (station && Math.hypot(spec.x - station.x, spec.z - station.z) < 34) continue;
            if (garage && Math.hypot(spec.x - garage.x, spec.z - garage.z) < 34) continue;
            picked.push(spec);
          }
          const near = new Set(picked);
          picked.sort((a, b) => (a.x - cx) ** 2 + (a.z - cz) ** 2 - ((b.x - cx) ** 2 + (b.z - cz) ** 2));
          const n = Math.min(picked.length, CAP);
          for (let i = 0; i < n; i++) {
            const spec = picked[i];
            pos.set(spec.x, 0, spec.z);
            // turn the model so its shopfront face (+Z) looks at the nearest road
            const half = citySize / 2;
            const roadX = Math.round((spec.x + half) / cityCell) * cityCell - half;
            const roadZ = Math.round((spec.z + half) / cityCell) * cityCell - half;
            const toRoadX = Math.abs(spec.x - roadX) <= Math.abs(spec.z - roadZ);
            const face = toRoadX
              ? spec.x > roadX
                ? -Math.PI / 2
                : Math.PI / 2
              : spec.z > roadZ
                ? Math.PI
                : 0;
            // the exported model keeps its shopfront on local -Z (Blender +Y becomes -Z)
            q.setFromAxisAngle(up, face + Math.PI);
            const vert = Math.min(1.35, Math.max(0.85, spec.height / 18));
            const along = Math.min(2.2, spec.depth / 36);
            const across = Math.min(2.0, spec.width / 30);
            scale.set(toRoadX ? along : across, vert, toRoadX ? across : along);
            m.compose(pos, q, scale);
            const tint = tints[Math.abs(Math.round(spec.x * 3 + spec.z * 7)) % tints.length];
            for (const inst of insts) {
              inst.setMatrixAt(i, m);
              inst.setColorAt(i, tint);
            }
          }
          for (const inst of insts) {
            inst.count = n;
            inst.instanceMatrix.needsUpdate = true;
            if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
          }
          // every style's box tier drops the buildings that are drawn in detail
          for (const key of Object.keys(styleMeshes)) {
            const mesh = styleMeshes[Number(key)];
            let far = 0;
            for (const spec of specs) {
              if (spec.style !== Number(key) || near.has(spec)) continue;
              pos.set(spec.x, 0, spec.z);
              q.setFromAxisAngle(up, spec.rotation);
              scale.set(spec.width, spec.height, spec.depth);
              m.compose(pos, q, scale);
              mesh.setMatrixAt(far, m);
              mesh.setColorAt(far, boxColour.set(spec.colour));
              far++;
            }
            mesh.count = far;
            mesh.instanceMatrix.needsUpdate = true;
            if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
          }
        };
        (window as unknown as { __ASSET__: unknown }).__ASSET__ = { model: 'residential.glb', meshes: meshes.length, cap: CAP, near: NEAR };
        (window as unknown as { __STYLE0__: unknown }).__STYLE0__ = specs.map((b) => ({
          x: b.x,
          z: b.z,
          w: b.width,
          h: b.height,
          d: b.depth,
          r: b.rotation,
        }));
      },
      undefined,
      () => {
        // the imported model is optional: the box city stays if it fails to load
      },
    );
  }

  setProgress(48, 'تجميع التاكسي…');
  const vehicle = new RaycastVehicle(world, CLASSIC_TAXI, start, 0);
  const taxi = createTaxi();
  scene.add(taxi.root);
  loadTaxiModel(taxi);

  setProgress(66, 'تجهيز الكاميرات والصوت…');
  const rig = new CameraRig(camera);
  const audio = new EngineAudio();
  let stepPhase = 0;
  // a city is never silent: a horn two streets away every so often
  let nextHornAt = 6 + Math.random() * 10;

  // ---- first-ride tutorial -------------------------------------------
  // Four steps, one line each, in Egyptian Arabic. It never blocks play: the
  // skip button and the saved flag both retire it for good.
  const TUTORIAL_KEY = 'yaosta.tutorial.v1';
  const tutorialEl = document.getElementById('tutorial');
  const tutorialText = document.getElementById('tutorial-text');
  const tutorialStepEl = document.getElementById('tutorial-step');
  const tutorialSkip = document.getElementById('tutorial-skip');
  let tutorialStep = (() => {
    try {
      return localStorage.getItem(TUTORIAL_KEY) === 'done' ? 4 : 0;
    } catch {
      return 0;
    }
  })();
  const tutorialLines = [
    'اركب التاكسي: دوس F',
    'امشي ناحية الراكب اللي مستني — العلامة الصفرا',
    'الراكب ركب. وصّله للعلامة التانية',
    'اتدفعت! كده المشوار خلص — كمّل براحتك',
  ];
  let tutorialShownAt = 0;
  const setTutorial = (step: number): void => {
    tutorialStep = step;
    tutorialShownAt = performance.now();
    if (!tutorialEl || !tutorialText || !tutorialStepEl) return;
    if (step >= tutorialLines.length) {
      tutorialEl.classList.add('hidden');
      try {
        localStorage.setItem(TUTORIAL_KEY, 'done');
      } catch {
        /* private mode: the tutorial simply shows again next time */
      }
      return;
    }
    tutorialText.textContent = tutorialLines[step];
    tutorialStepEl.textContent = `${step + 1} / ${tutorialLines.length}`;
    tutorialEl.classList.remove('hidden');
  };
  tutorialSkip?.addEventListener('click', () => setTutorial(tutorialLines.length));
  const input = new InputManager();
  const hud = new Hud();
  wireTouchControls(input);

  const bodyPos = new THREE.Vector3();
  const bodyQuat = new THREE.Quaternion();

  // ---- the driver on foot ----------------------------------------------
  const hero = createHero();
  scene.add(hero.root);
  const heroBody = new HeroController(world, { x: start.x - 2.6, y: 1.1, z: start.z });
  let mode: 'foot' | 'driving' = 'foot';
  let heroHeading = 0;
  // door 0 is the driver door (left front); it animates open on enter/exit
  let doorTarget = 0;
  let doorAmount = 0;
  let pendingMode: 'foot' | 'driving' | null = null;
  let modeTimer = 0;
  const prompt = document.getElementById('prompt');
  const tripCard = document.getElementById('trip-card');
  const tripStars = document.getElementById('trip-stars');
  const tripFare = document.getElementById('trip-fare');
  const tripTip = document.getElementById('trip-tip');
  const tripMetres = document.getElementById('trip-metres');
  const tripLine = document.getElementById('trip-line');
  let shownCard = 0;

  const carPosition = () => {
    const t = vehicle.body.translation();
    return new THREE.Vector3(t.x, t.y, t.z);
  };

  const placeHeroBesideCar = () => {
    const t = vehicle.body.translation();
    const r = vehicle.body.rotation();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w));
    const pos = new THREE.Vector3(t.x, t.y, t.z).addScaledVector(right, -1.35);
    heroBody.teleport(pos.x, 1.05, pos.z);
    heroHeading = Math.atan2(-right.z, -right.x);
  };

  const enterCar = () => {
    if (mode === 'driving' || pendingMode) return;
    if (carPosition().distanceTo(new THREE.Vector3(heroBody.position.x, carPosition().y, heroBody.position.z)) > 4.2) return;
    pendingMode = 'driving';
    modeTimer = 0;
    doorTarget = 1;
    audio.doorThud();
    window.setTimeout(() => audio.ignition(), 520);
    if (prompt) prompt.classList.add('hidden');
  };

  const exitCar = () => {
    if (mode === 'foot' || pendingMode) return;
    pendingMode = 'foot';
    modeTimer = 0;
    doorTarget = 1;
    audio.doorThud();
  };

  const finishModeChange = () => {
    if (pendingMode === 'driving') {
      mode = 'driving';
      hero.setVisible(false);
      rig.set('chase');
    } else if (pendingMode === 'foot') {
      mode = 'foot';
      hero.setVisible(true);
      placeHeroBesideCar();
      rig.set('chase');
    }
    pendingMode = null;
    doorTarget = 0;
  };

  const heroPos = () => new THREE.Vector3(heroBody.position.x, heroBody.position.y, heroBody.position.z);

  const nearCar = () =>
    carPosition().distanceTo(new THREE.Vector3(heroBody.position.x, carPosition().y, heroBody.position.z)) < 4.2;

  const insideHome = () => {
    if (!home) return false;
    const p = heroPos();
    return Math.hypot(p.x - home.position.x, p.z - home.position.z) < 9 && p.y < 40;
  };

  const insideElevator = () => {
    if (!home) return false;
    const p = heroPos();
    const c = home.carCentre();
    return Math.hypot(p.x - c.x, p.z - c.z) < 1.5 && Math.abs(p.y - c.y) < 2.4;
  };

  const atHomeEntrance = () => {
    if (!home) return false;
    const p = heroPos();
    return Math.hypot(p.x - home.position.x, p.z - (home.position.z + 7.5)) < 3.2 && p.y < 3;
  };

  const flatDoorWorld = () => (home ? home.position.clone().add(home.flatDoorPosition) : new THREE.Vector3());

  const atFlatDoor = () => {
    if (!home) return false;
    const door = flatDoorWorld();
    const p = heroPos();
    return Math.hypot(p.x - door.x, p.z - (door.z - 0.6)) < 2.2 && Math.abs(p.y - (door.y + 1)) < 1.6;
  };

  const enterFlat = () => {
    if (!home) return;
    heroBody.teleport(home.position.x, home.position.y + HOME_FLOOR_HEIGHT * 5 + 1.05, home.position.z - 3.4);
    heroHeading = Math.PI;
  };

  const useElevator = () => {
    if (!home) return;
    if (insideElevator()) {
      home.requestFloor(home.elevatorFloor >= HOME_BUILDING_FLOOR ? 0 : HOME_BUILDING_FLOOR);
      return;
    }
    home.setDoors(true);
    if (home.elevatorFloor !== 0) home.requestFloor(0);
  };

  const enterHome = () => {
    if (!home) return;
    const p = home.position;
    heroBody.teleport(p.x, 1.05, p.z + 4.2);
    heroHeading = Math.PI;
  };

  const toggleVehicle = () => {
    if (mode === 'driving') {
      exitCar();
      return;
    }
    if (pendingMode) return;
    if (atHomeEntrance()) {
      enterHome();
      return;
    }
    if (atFlatDoor()) {
      enterFlat();
      return;
    }
    if (insideHome()) {
      useElevator();
      return;
    }
    if (nearCar()) enterCar();
  };

  rig.snapTo(new THREE.Vector3(start.x, start.y, start.z), new THREE.Quaternion());

  let hudVisible = true;
  let muted = false;

  const doReset = () => {
    vehicle.teleport(start, 0);
    rig.snapTo(new THREE.Vector3(start.x, start.y, start.z), new THREE.Quaternion());
  };

  const doSelfTest = () => {
    const report = runSelfTest(vehicle, world, start);
    hud.dev(`اختبار الفيزياء:\n${JSON.stringify(report, null, 2)}`);
    const box = document.getElementById('selftest-banner');
    if (box) {
      box.classList.remove('hidden');
      box.textContent = `0–100: ${report.accel0to100Seconds}s · فرملة 80–0: ${report.braking80to0Metres}m · ميل الجسم: ${report.maxRollDegrees}° · انزلاق الهاندبريك: ${report.handbrakeYawDegrees}°`;
      window.setTimeout(() => box.classList.add('hidden'), 9000);
    }
    return report;
  };

  /** refuel at the station: F there fills the tank and takes the money */
  const tryRefuel = (): boolean => {
    if (!station || !fuel || mode !== 'driving') return false;
    const t = vehicle.body.translation();
    if (Math.hypot(t.x - station.x, t.z - station.z) > station.radius) return false;
    if (vehicle.speedKmh > 6) return false;
    const litres = fuel.capacity - fuel.litres;
    if (litres < 0.4) {
      flashText = 'التنك مليان';
      flashFor = 2.2;
      return true;
    }
    const cost = Math.ceil(litres * fuel.pricePerLitre);
    if (!fare || !fare.spend(cost)) {
      flashText = `مش معاك ${cost} جنيه`;
      flashFor = 2.6;
      return true;
    }
    fuel.fillToFull();
    flashText = `اتعبّى بنزين — ${cost} جنيه`;
    flashFor = 2.6;
    return true;
  };

  /** repair the cab at the workshop: F there takes the money and resets the body */
  const tryRepair = (): boolean => {
    if (!garage || mode !== 'driving') return false;
    const t = vehicle.body.translation();
    if (Math.hypot(t.x - garage.x, t.z - garage.z) > garage.radius) return false;
    if (vehicle.speedKmh > 6) return false;
    if (damage.health > 99.5) {
      flashText = 'العربية سليمة';
      flashFor = 2;
      return true;
    }
    const cost = repairCost(damage.health);
    if (!fare || !fare.spend(cost)) {
      flashText = `مش معاك ${cost} جنيه`;
      flashFor = 2.6;
      return true;
    }
    damage.repair();
    flashText = `اتصلّحت — ${cost} جنيه`;
    flashFor = 2.6;
    return true;
  };

  input.onAction((action) => {
    switch (action) {
      case 'camera':
        rig.next();
        break;
      case 'reset':
        doReset();
        break;
      case 'selftest':
        doSelfTest();
        break;
      case 'devpanel':
        hud.toggleDevPanel();
        break;
      case 'togglehud':
        hudVisible = !hudVisible;
        hud.setVisible(hudVisible);
        break;
      case 'mute':
        muted = !muted;
        audio.setMuted(muted);
        break;
      case 'interact':
        if (!tryRepair() && !tryRefuel()) toggleVehicle();
        break;
      case 'horn':
        audio.setHorn(true);
        window.setTimeout(() => audio.setHorn(false), 380);
        break;
    }
  });

  window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });

  const loop = new GameLoop(
    1 / 60,
    (dt) => {
      const controls = input.state();
      if (pendingMode) {
        modeTimer += dt;
        if (modeTimer > 0.55) finishModeChange();
        vehicle.update(dt, { throttle: 0, brake: 0.5, steer: 0, handbrake: true });
      } else if (mode === 'driving') {
        fuel?.update(dt, vehicle.speedKmh, controls.throttle);
        // a dry tank cannot pull: the cab coasts to a stop
        vehicle.update(dt, {
          ...controls,
          throttle: fuel?.empty ? 0 : controls.throttle * damage.powerScale,
        });
      } else {
        // parked car: hold the brakes so it cannot creep
        vehicle.update(dt, { throttle: 0, brake: 0.4, steer: 0, handbrake: true });
        if (vehicle.speedKmh < 3) {
          vehicle.body.setLinvel({ x: 0, y: vehicle.body.linvel().y, z: 0 }, true);
        }
        const forward = controls.throttle - controls.brake;
        const turn = controls.steer;
        const speedFactor = forward < 0 ? -1 : 1;
        heroHeading -= turn * 2.4 * dt * speedFactor;
        const fwd = new THREE.Vector3(Math.sin(heroHeading), 0, Math.cos(heroHeading));
        const move = forward * (dt > 0 ? 1 : 0);
        heroBody.update(dt, move * fwd.z, move * fwd.x, controls.brake > 0.5);
        const p = heroBody.position;
        hero.root.position.set(p.x, p.y - 0.85, p.z);
        hero.root.rotation.y = heroHeading;
        hero.update(dt, Math.abs(forward) * 3.1, turn);
        // a footstep every stride, paced by how far the hero actually moved
        if (Math.abs(forward) > 0.1) {
          stepPhase += Math.abs(forward) * dt * 3.1;
          if (stepPhase > 0.62) {
            stepPhase = 0;
            audio.footstep();
          }
        }
      }
      home?.update(dt);
      world.step();
    },
    (_alpha, frameDt) => {
      updateDayNight(frameDt, camera.position);
      // distance detail: small street furniture only draws when it can be seen
      const focusX = camera.position.x;
      const focusZ = camera.position.z;
      for (let i = 0; i < cityVisualDetail.length; i++) {
        const d = cityVisualDetail[i];
        const dx = d.x - focusX;
        const dz = d.z - focusZ;
        const on = dx * dx + dz * dz < d.dist * d.dist;
        if (d.mesh.visible !== on) d.mesh.visible = on;
      }
      buildingLod?.(frameDt);
      pedestrians?.update(frameDt, camera.position);
      nextHornAt -= frameDt;
      if (nextHornAt <= 0) {
        nextHornAt = 7 + Math.random() * 16;
        audio.distantHorn();
      }
      signals?.update(frameDt);
      traffic?.update(frameDt, camera.position, signals?.isRed, { x: vehicle.body.translation().x, z: vehicle.body.translation().z });
      doorAmount += (doorTarget - doorAmount) * Math.min(1, frameDt * 7);
      taxi.setDoor(0, doorAmount);
      syncTaxi(taxi, vehicle);
      const t = vehicle.body.translation();
      const r = vehicle.body.rotation();
      bodyPos.set(t.x, t.y, t.z);
      bodyQuat.set(r.x, r.y, r.z, r.w);
      const v = vehicle.body.linvel();
      // a harsh stop is a drop of speed faster than 9 m/s²: the rider feels it
      const planarSpeed = Math.hypot(v.x, v.z);
      const decel = (lastPlanarSpeed - planarSpeed) / Math.max(frameDt, 1e-3);
      // a jump in position is a teleport (reset, debug hook), not a knock
      const jumped = Math.hypot(t.x - lastPos.x, t.z - lastPos.z) > 6;
      if (!jumped && planarSpeed > 5 && decel > 9) harshCount += 1;
      // a knock hard enough to bend the body: the faster it was, the worse
      if (!jumped && mode === 'driving' && lastPlanarSpeed > 6 && decel > 18) {
        damage.hit(lastPlanarSpeed - 2);
        flashText = damage.wrecked
          ? `خبطة جامدة! العربية بايظة`
          : `خبطة! حالة العربية ${Math.round(damage.health)}%`;
        flashFor = 2.4;
      }
      lastPlanarSpeed = planarSpeed;
      lastPos.x = t.x;
      lastPos.z = t.z;
      const fareState = fare ? fare.update(frameDt, { x: t.x, z: t.z, speed: planarSpeed, harsh: harshCount }) : null;
      if (tutorialStep === 0 && mode === 'driving') setTutorial(1);
      else if (tutorialStep === 1 && fareState && (fareState.state === 'onboard' || fareState.state === 'boarding')) setTutorial(2);
      else if (tutorialStep === 2 && fareState && fareState.card) setTutorial(3);
      else if (tutorialStep === 3 && tutorialShownAt > 0 && performance.now() - tutorialShownAt > 6000) setTutorial(4);
      farePrompt = fareState && fareState.prompt ? fareState.prompt : '';
      if (fareState && fareState.card && fareState.card.id !== shownCard && tripCard) {
        shownCard = fareState.card.id;
        const c = fareState.card;
        if (tripStars) tripStars.textContent = '★'.repeat(c.rating) + '☆'.repeat(5 - c.rating);
        if (tripFare) tripFare.textContent = c.fare.toString();
        if (tripTip) tripTip.textContent = c.tip > 0 ? `+ ${c.tip} بقشيش` : '';
        if (tripMetres) {
          tripMetres.textContent = c.metres >= 1000 ? `${(c.metres / 1000).toFixed(1)} كم` : `${c.metres} متر`;
        }
        if (tripLine) tripLine.textContent = c.line;
        tripCard.classList.remove('hidden');
        window.setTimeout(() => tripCard.classList.add('hidden'), 6000);
      }
      const av = vehicle.body.angvel();
      const speed = Math.hypot(v.x, v.z);
      const freeCam = (window as unknown as { __FREECAM__?: { x: number; y: number; z: number; tx: number; ty: number; tz: number } }).__FREECAM__;
      // a short cut on the passenger getting in, then straight back to the cab
      const boarding = fareState?.state === 'boarding' ? fare?.passengerAt() : null;
      // latch the spot: the passenger is inside the cab within ~1.5 s, and the
      // cut should still play out instead of snapping back mid-walk
      if (boarding && !freeCam) {
        boardShotAt = { x: boarding.x, z: boarding.z };
        boardShot = Math.max(boardShot, BOARD_CUT);
      }
      boardShot = Math.max(0, boardShot - frameDt);
      if (boardShot > 0 && boardShotAt) {
        const dx = boardShotAt.x - t.x;
        const dz = boardShotAt.z - t.z;
        const len = Math.hypot(dx, dz) || 1;
        const ux = dx / len;
        const uz = dz / len;
        // side-on view: the passenger and the cab have to share the frame, so
        // stand off the passenger-to-car axis and look at the midpoint
        const midX = (boardShotAt.x + t.x) * 0.5;
        const midZ = (boardShotAt.z + t.z) * 0.5;
        const want = Math.max(5.2, len * 1.5);
        const sides = [
          { x: -uz, z: ux },
          { x: uz, z: -ux },
        ];
        let bestSide = sides[0];
        let bestRoom = -1;
        for (const side of sides) {
          const ray = new RAPIER.Ray({ x: midX, y: 2.8, z: midZ }, { x: side.x, y: 0, z: side.z });
          const hit = world.castRay(ray, want + 1.4, true, undefined, undefined, heroBody.body.collider(0), vehicle.body);
          const room = hit ? hit.timeOfImpact : want + 1.4;
          if (room > bestRoom) {
            bestRoom = room;
            bestSide = side;
          }
        }
        const reach = Math.min(want, Math.max(2.6, bestRoom - 0.45));
        camera.position.set(midX + bestSide.x * reach, 2.75, midZ + bestSide.z * reach);
        camera.lookAt(midX, 1.1, midZ);
      } else if (freeCam) {
        camera.position.set(freeCam.x, freeCam.y, freeCam.z);
        camera.lookAt(freeCam.tx, freeCam.ty, freeCam.tz);
      } else if (mode === 'driving') {
        rig.update(bodyPos, bodyQuat, vehicle.speedKmh, speed * av.y, frameDt);
        // the chase camera must not end up inside a wall or inside the cab:
        // pull it in along the boom, never closer than 2.6 m from the car
        {
          const pivot = new THREE.Vector3(bodyPos.x, bodyPos.y + 1.2, bodyPos.z);
          const toCam = new THREE.Vector3().subVectors(camera.position, pivot);
          const boomLen = toCam.length();
          if (boomLen > 2.4) {
            toCam.normalize();
            const boomRay = new RAPIER.Ray(
              { x: pivot.x, y: pivot.y, z: pivot.z },
              { x: toCam.x, y: toCam.y, z: toCam.z },
            );
            const boomHit = world.castRay(boomRay, boomLen, true, undefined, undefined, undefined, vehicle.body);
            if (boomHit && boomHit.timeOfImpact < boomLen) {
              // awnings and ceilings count, not just walls: the boom is 3D now
              const keep = Math.max(1.9, boomHit.timeOfImpact - 0.3);
              camera.position.copy(pivot).addScaledVector(toCam, keep);
            }
          }
        }
        // the fare line has to show while driving: that is when it matters
        flashFor = Math.max(0, flashFor - frameDt);
        const nearStation = station
          ? Math.hypot(t.x - station.x, t.z - station.z) < station.radius
          : false;
        const stationPrompt = nearStation && vehicle.speedKmh < 6 ? 'اضغط F وعبّي بنزين' : '';
        const dryPrompt = fuel?.empty ? 'خلص البنزين — لف على محطة' : '';
        const nearGarage = garage
          ? Math.hypot(t.x - garage.x, t.z - garage.z) < garage.radius
          : false;
        const repairPrompt =
          nearGarage && vehicle.speedKmh < 6 && damage.health < 99.5
            ? `اضغط F تصلّح — ${repairCost(damage.health)} جنيه`
            : '';
        const wreckPrompt = damage.wrecked ? 'العربية بايظة — ودّيها الورشة' : '';
        // the radar at the checkpoint reads the cab as it goes through
        radarCooldown = Math.max(0, radarCooldown - frameDt);
        if (checkpoint && radarCooldown === 0 && fare) {
          // a fast cab can cross the whole radius between two frames, so the
          // radar reads the path it swept, not just where it happened to be
          const near = segmentDistance(checkpoint.x, checkpoint.z) < checkpoint.radius;
          if (near && vehicle.speedKmh > checkpoint.limitKmh) {
            radarCooldown = 20;
            if (fare.spend(checkpoint.fine)) {
              flashText = `رادار! غرامة ${checkpoint.fine} جنيه`;
            } else {
              flashText = `رادار! غرامة ${checkpoint.fine} جنيه — مش معاك`;
            }
            flashFor = 2.8;
          }
        }
        if (healthFillEl) {
          healthFillEl.style.width = `${Math.max(0, Math.round(damage.ratio * 100))}%`;
          healthFillEl.style.background =
            damage.ratio > 0.6 ? '#5fd07a' : damage.ratio > 0.3 ? '#e0b13c' : '#d64545';
        }
        if (healthTextEl) {
          healthTextEl.textContent = damage.wrecked ? 'بايظة' : `حالة ${Math.round(damage.health)}%`;
        }
        const line = flashFor > 0
          ? flashText
          : repairPrompt || stationPrompt || wreckPrompt || dryPrompt || farePrompt;
        if (prompt) {
          prompt.textContent = line;
          prompt.classList.toggle('hidden', line === '');
        }
      } else {
        const eye = hero.root.position.clone().add(new THREE.Vector3(0, 1.55, 0));
        if (insideHome()) {
          rig.updateFirstPerson(eye, heroHeading, frameDt);
          hero.setVisible(false);
        } else {
          hero.setVisible(true);
        // keep the on-foot camera out of walls: shorten the boom on a hit
        const want = 4.2;
        const back = new THREE.Vector3(Math.sin(heroHeading), 0, Math.cos(heroHeading)).multiplyScalar(-1);
        const target = eye.clone().add(back).add(new THREE.Vector3(0, 0.75, 0));
        const dir = target.sub(eye);
        const len = dir.length();
        dir.divideScalar(len || 1);
        const ray = new RAPIER.Ray({ x: eye.x, y: eye.y, z: eye.z }, { x: dir.x, y: dir.y, z: dir.z });
        // the ray starts inside the hero's own capsule, so skip it and the taxi:
        // without that it hits at zero distance and glues the camera to the head
        const hit = world.castRay(ray, len, true, undefined, undefined, heroBody.body.collider(0), vehicle.body);
        const boom = hit ? Math.max(1.1, Math.min(want, hit.timeOfImpact - 0.25)) : want;
        rig.updateFoot(hero.root.position.clone(), heroHeading, frameDt, boom);
        }
        let hint = '';
        if (farePrompt) hint = farePrompt;
        else if (insideElevator()) hint = home?.isMoving ? 'الأسانسير بيتحرك…' : 'اضغط F تروح الدور التاني';
        else if (insideHome()) hint = 'اضغط F تنادي الأسانسير';
        else if (atHomeEntrance()) hint = 'اضغط F تدخل العمارة';
        else if (atFlatDoor()) hint = 'اضغط F تدخل الشقة';
        else if (nearCar()) hint = 'اضغط F تركب التاكسي';
        if (prompt) {
          prompt.textContent = hint;
          prompt.classList.toggle('hidden', hint === '');
        }
      }

      // The dome follows the camera: a fixed dome leaves the camera outside it
      // once the car drives to the far corner of a 2.5 km city.
      sky.position.copy(camera.position);
      sun.position.set(t.x + 80, 52, t.z - 58);
      sun.target.position.set(t.x, 0, t.z);

      const slip = Math.abs(vehicle.acceleration) > 6 ? 1 : Math.min(1, Math.abs(av.y) * 0.35);
      if (mode === 'driving') {
        audio.update(vehicle.engineRpm, input.state().throttle, vehicle.speedKmh, slip, vehicle.currentGear);
      } else {
        audio.update(700, 0, 0, 0, 1);
      }

      hud.update(
        {
          speedKmh: vehicle.speedKmh,
          rpm: vehicle.engineRpm,
          maxRpm: CLASSIC_TAXI.engine.maxRpm,
          gear: vehicle.currentGear,
          gearCount: vehicle.gearCount,
          fps: loop.fps,
          camera: rig.label(),
          handbrake: input.state().handbrake,
          money: fareState?.money ?? 0,
          trips: fareState?.trips ?? 0,
          fuel: fuel?.ratio ?? 1,
          running: fareState?.running ?? 0,
          metres: fareState?.metres ?? 0,
          patience: fareState?.patience ?? 1,
          fareState: fareState?.state,
        },
        performance.now(),
      );

      if (minimap) {
        const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(bodyQuat);
        const dest = fare?.points().destination;
        minimap.draw(t.x, t.z, Math.atan2(fwd.x, fwd.z), dest ? { x: dest.x, z: dest.z } : undefined);
      }

      const info = renderer.info.render;
      hud.dev(
        [
          `السرعة: ${vehicle.speedKmh.toFixed(1)} كم/س`,
          `الدوران: ${vehicle.engineRpm.toFixed(0)} rpm · غيار ${vehicle.currentGear}`,
          `ميل الجسم: ${vehicle.attitude.roll.toFixed(2)}° · ميل أمامي/خلفي: ${vehicle.attitude.pitch.toFixed(2)}°`,
          `تلامس الكاوتش: ${vehicle.wheels.map((w) => (w.inContact ? '✓' : '✗')).join(' ')}`,
          `مثلثات: ${info.triangles.toLocaleString('en')} · نداءات رسم: ${info.calls}`,
          `FPS: ${loop.fps}`,
        ].join('\n'),
      );

      renderer.render(scene, camera);
    },
  );

  setProgress(84, 'تحميل الخطوط…');
  await document.fonts.ready;

  setProgress(100, 'جاهز');
  const loading = document.getElementById('loading');
  const startOverlay = document.getElementById('start-overlay');
  const startButton = document.getElementById('start-button');

  // The loading panel hands over to the start screen; the start screen is the
  // only thing that can trigger audio, so it has to be clickable.
  loading?.classList.add('hidden');
  startOverlay?.classList.remove('hidden');

  const begin = () => {
    loading?.classList.add('hidden');
    startOverlay?.classList.add('hidden');
    loop.start();
    // Audio needs a gesture, but it must never block the game from starting:
    // a headless or muted browser can leave resume() pending forever.
    void audio.start().then(() => audio.startAmbience()).catch(() => undefined);
  };

  startButton?.addEventListener('click', () => {
    begin();
    setTutorial(tutorialStep);
  });

  // The scene renders behind the menu so the start screen shows the live track.
  loop.start();

  // ?fps=1 runs a short self-timing benchmark and leaves the numbers on
  // window.__FPS__. Measuring from inside the page is the only honest way to
  // get a frame rate: an outside tool has to drive the page, which costs more
  // than the thing being measured.
  if (params.get('fps') === '1') {
    window.setTimeout(() => {
      const started = performance.now();
      let frames = 0;
      const tick = (): void => {
        frames += 1;
        if (performance.now() - started < 4000) {
          requestAnimationFrame(tick);
          return;
        }
        const secs = (performance.now() - started) / 1000;
        let gpu = 'n/a';
        try {
          const gl = renderer.getContext();
          const dbg = gl.getExtension('WEBGL_debug_renderer_info');
          if (dbg) gpu = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL));
        } catch {
          gpu = 'unavailable';
        }
        (window as unknown as { __FPS__: unknown }).__FPS__ = {
          fps: Math.round((frames / secs) * 10) / 10,
          frames,
          secs: Math.round(secs * 100) / 100,
          tris: renderer.info.render.triangles,
          calls: renderer.info.render.calls,
          dpr: renderer.getPixelRatio(),
          size: [renderer.domElement.width, renderer.domElement.height],
          gpu,
        };
      };
      requestAnimationFrame(tick);
    }, 3500);
  }

  (window as unknown as { __YAOSTA__: unknown }).__YAOSTA__ = {
    vehicle,
    world,
    renderer,
    scene,
    camera,
    rig,
    runSelfTest: doSelfTest,
    reset: doReset,
    heroBody,
    hero,
    get home() {
      return home;
    },
    get mode() {
      return mode;
    },
    get fare() {
      return fare;
    },
    get fuel() {
      return fuel;
    },
    get station() {
      return station;
    },
    get damage() {
      return damage;
    },
    get garage() {
      return garage;
    },
    get checkpoint() {
      return checkpoint;
    },
  };

  if (params.get('selftest') === '1') {
    window.setTimeout(() => {
      const report = doSelfTest();
      const out = document.getElementById('selftest-report');
      if (out) out.classList.remove('hidden');
      console.log('SELFTEST', JSON.stringify(report));
    }, 600);
  }
}

boot().catch((err: unknown) => {
  console.error(err);
  const label = document.getElementById('loading-text');
  if (label) label.textContent = `خطأ في التحميل: ${err instanceof Error ? err.message : String(err)}`;
});
