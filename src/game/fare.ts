// Milestone 5: one passenger, one trip, one fare. The passenger stands on the
// kerb under a marker; stop next to them and they get in, then drive to the
// drop-off marker to be paid.
import * as THREE from 'three';
import { signTexture } from '../world/textures';
import { createHero, type HeroVisual } from '../characters/hero';
import type { City } from '../world/city/generator';

export type FareState = 'waiting' | 'boarding' | 'onboard' | 'done';

export interface TripCard {
  id: number;
  fare: number;
  tip: number;
  metres: number;
  rating: number;
  line: string;
}

export interface FareUpdate {
  prompt: string;
  money: number;
  state: FareState;
  trips: number;
  metres: number;
  card: TripCard | null;
  /** the meter as it stands during the trip: what the rider owes right now */
  running: number;
  /** 0..1: how much patience the rider has left, drained by waiting */
  patience: number;
}

export interface FareSystem {
  group: THREE.Group;
  update(dt: number, taxi: { x: number; z: number; speed: number; harsh?: number }): FareUpdate;
  readonly money: number;
  readonly trips: number;
  points(): { state: FareState; here: KerbPoint; destination: KerbPoint };
  /** where the waiting passenger is standing right now, for the boarding shot */
  passengerAt(): { x: number; z: number } | null;
  /** takes money out of the wallet; false when there is not enough */
  spend(amount: number): boolean;
  /** dev only (?pose=board): stand a rider next to the cab for the boarding shot */
  debugPlaceAt(x: number, z: number): void;
  /** dev only (?chatter=n): bring the rider's next line forward n seconds */
  debugChatter(seconds: number): void;
}

const PICKUP_RADIUS = 8;
const DROP_RADIUS = 12;
const STOP_SPEED = 4;
const FARE_PER_KM = 4;
const MIN_FARE = 8;
const WAIT_PER_MIN = 2;
const SAVE_KEY = 'yaosta.save.v1';

const HAPPY_LINES = [
  'شكرًا يا أسطى، ربنا يخليك',
  'تسلم إيدك، الطريق كان حلو',
  'أنا نازل هنا، شكرًا',
  'ربنا يكرمك يا معلم',
];

const COOL_LINES = [
  'وصلت، شكرًا… بس الفرامل كانت قوية',
  'أه، وصلنا. على مهلك في المرة الجاية',
  'ماشي، شكرًا. الطريق كان تعبان شوية',
];

// what the rider says while the meter runs
const CHATTER = [
  'الله يكرمك، أنا رايح مشوار مهم',
  'الطريق من هنا أسرع',
  'حاسب من المطبات',
  'الجو حرّ النهاردة',
  'ربنا يسترها معاك',
  'لو في بنزينة قريبة قوللي',
];

const PICKUP_COLOUR = 0xffcf4d;
const DROP_COLOUR = 0x54e08a;

interface KerbPoint {
  x: number;
  z: number;
  facing: number;
}

// A kerb point can land inside a building footprint, which puts a passenger in a
// wall and a drop-off marker the car can never reach. Reject those.
function insideBuilding(city: City, x: number, z: number, margin = 1.4): boolean {
  for (const b of city.buildings) {
    const dx = x - b.x;
    const dz = z - b.z;
    const c = Math.cos(b.rotation);
    const s = Math.sin(b.rotation);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    if (Math.abs(lx) < b.width / 2 + margin && Math.abs(lz) < b.depth / 2 + margin) return true;
  }
  return false;
}

function kerbPoint(city: City, from: { x: number; z: number }, minDist: number, maxDist: number): KerbPoint {
  for (let attempt = 0; attempt < 240; attempt++) {
    const road = city.roads[Math.floor(Math.random() * city.roads.length)];
    const a = city.intersections[road.a];
    const b = city.intersections[road.b];
    const t = 0.2 + Math.random() * 0.6;
    const x = a.x + (b.x - a.x) * t;
    const z = a.z + (b.z - a.z) * t;
    const d = Math.hypot(x - from.x, z - from.z);
    if (d < minDist || d > maxDist) continue;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const side = Math.random() < 0.5 ? -1 : 1;
    const nx = (-dz / len) * side;
    const nz = (dx / len) * side;
    const off = road.width / 2 + 2.6;
    const px = x + nx * off;
    const pz = z + nz * off;
    if (insideBuilding(city, px, pz)) continue;
    // the paved ground stops at the city edge: a fare point beyond it puts the
    // rider on bare sand outside the built-up area
    const edge = city.size / 2 - 40;
    if (Math.abs(px) > edge || Math.abs(pz) > edge) continue;
    // face the road, so the passenger looks like they are hailing a cab
    return { x: px, z: pz, facing: Math.atan2(-nx, -nz) };
  }
  return { x: from.x + minDist, z: from.z, facing: 0 };
}

export function createFareSystem(city: City, spawn: { x: number; z: number }): FareSystem {
  const group = new THREE.Group();

  const markerGroup = new THREE.Group();
  group.add(markerGroup);

  const coneMat = new THREE.MeshStandardMaterial({
    color: PICKUP_COLOUR,
    emissive: PICKUP_COLOUR,
    emissiveIntensity: 0.85,
    roughness: 0.35,
  });
  // a hailing plaque over the passenger's head, always turned to the cab: an
  // inverted cone read as a road sign hanging in mid air with no pole
  const cone = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.68),
    new THREE.MeshBasicMaterial({ map: signTexture(['تاكسي'], '#141414', '#ffcf4d', 120), side: THREE.DoubleSide }),
  );
  cone.position.y = 2.28;
  markerGroup.add(cone);
  // a proper signpost: a slim pole from the pavement up to the plaque
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.05, 1.95, 6),
    new THREE.MeshStandardMaterial({ color: 0x6f6a5e, roughness: 0.8, metalness: 0.2 }),
  );
  pole.position.y = 0.98;
  markerGroup.add(pole);

  const ringMat = new THREE.MeshBasicMaterial({
    color: PICKUP_COLOUR,
    transparent: true,
    opacity: 0.8,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.42, 40), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  markerGroup.add(ring);

  const pulseMat = new THREE.MeshBasicMaterial({
    color: PICKUP_COLOUR,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const pulse = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 32), pulseMat);
  pulse.rotation.x = -Math.PI / 2;
  pulse.position.y = 0.05;
  markerGroup.add(pulse);

  let passenger: HeroVisual = createHero(0xd9e3ee, 0x37414c, 0xa9744f);
  passenger.setHail(true);
  group.add(passenger.root);

  let state: FareState = 'waiting';
  let money = 0;
  let trips = 0;
  let boardTimer = 0;
  let waitingSeconds = 0;
  let tripStartMs = 0;
  let harshAtStart = 0;
  let card: TripCard | null = null;
  let cardFor = 0;
  let cardId = 0;

  // A shift has to survive a page reload, so the wallet lives in localStorage.
  const save = () => {
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, money, trips }));
    } catch {
      // private mode or a full quota: the shift just does not persist
    }
  };
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { money?: number; trips?: number };
      if (typeof parsed.money === 'number' && parsed.money >= 0) money = Math.round(parsed.money);
      if (typeof parsed.trips === 'number' && parsed.trips >= 0) trips = Math.round(parsed.trips);
    }
  } catch {
    // corrupt or unreadable save: start the shift from zero
  }
  let bob = 0;
  let pulseAge = 0;
  let tripMetres = 0;
  let lastX = 0;
  let lastZ = 0;
  let message = '';
  let messageFor = 0;
  // rider chatter: a rider who talks makes the cab feel alive
  let lastHarsh = 0;
  let nearSaid = false;
  let chatterIn = 9;
  let chatterOverride: number | null = null;
  let here = kerbPoint(city, spawn, 40, 90);
  let destination = kerbPoint(city, spawn, 180, 380);

  const tint = (colour: number) => {
    coneMat.color.setHex(colour);
    (cone.material as THREE.MeshBasicMaterial).color.setHex(colour);
    coneMat.emissive.setHex(colour);
    ringMat.color.setHex(colour);
    pulseMat.color.setHex(colour);
  };

  const place = (point: KerbPoint, colour: number) => {
    markerGroup.position.set(point.x, 0, point.z);
    tint(colour);
    passenger.root.position.set(point.x, 0, point.z);
    passenger.root.rotation.y = point.facing;
    passenger.setHail(true);
    passenger.setVisible(true);
  };
  place(here, PICKUP_COLOUR);

  const update = (dt: number, taxi: { x: number; z: number; speed: number; harsh?: number }): FareUpdate => {
    bob += dt;
    pulseAge += dt;
    cone.position.y = 2.45 + Math.sin(bob * 2.2) * 0.1;
    cone.rotation.y = Math.atan2(taxi.x - markerGroup.position.x, taxi.z - markerGroup.position.z);
    ring.rotation.z += dt * 0.7;
    const cycle = (pulseAge % 1.6) / 1.6;
    pulse.scale.setScalar(0.6 + cycle * 1.35);
    pulseMat.opacity = 0.4 * (1 - cycle);
    passenger.update(dt, 0, 0);
    messageFor = Math.max(0, messageFor - dt);
    cardFor = Math.max(0, cardFor - dt);
    if (cardFor <= 0) card = null;

    const toHere = Math.hypot(taxi.x - here.x, taxi.z - here.z);
    const toDest = Math.hypot(taxi.x - destination.x, taxi.z - destination.z);

    if (state === 'waiting') {
      if (toHere < PICKUP_RADIUS && taxi.speed < STOP_SPEED) {
        state = 'boarding';
        boardTimer = 0;
        markerGroup.visible = false;
        passenger.setHail(false);
        message = 'الراكب جاي…';
        messageFor = 2;
      }
    } else if (state === 'boarding') {
      // walk to the near side of the cab, then get in
      boardTimer += dt;
      const px = passenger.root.position.x;
      const pz = passenger.root.position.z;
      const dx = taxi.x - px;
      const dz = taxi.z - pz;
      const dist = Math.hypot(dx, dz) || 1;
      const arrive = 1.7;
      if (dist > arrive && boardTimer < 3.5) {
        const step = Math.min(dist - arrive, 1.8 * dt);
        passenger.root.position.x = px + (dx / dist) * step;
        passenger.root.position.z = pz + (dz / dist) * step;
        passenger.root.rotation.y = Math.atan2(dx, dz);
        passenger.update(dt, 1.8, 0);
      } else {
        passenger.setVisible(false);
        state = 'onboard';
        tripMetres = 0;
        waitingSeconds = 0;
        tripStartMs = performance.now();
        harshAtStart = taxi.harsh ?? 0;
        lastHarsh = taxi.harsh ?? 0;
        nearSaid = false;
        chatterIn = chatterOverride ?? 10;
        lastX = taxi.x;
        lastZ = taxi.z;
        place(destination, DROP_COLOUR);
        passenger.setVisible(false);
        message = 'الراكب ركب — ودّيه للعلامة الخضرا';
        messageFor = 4;
      }
    } else if (state === 'onboard') {
      const step = Math.hypot(taxi.x - lastX, taxi.z - lastZ);
      // ignore teleports so a respawn cannot bill the rider for the jump
      if (step < 5) tripMetres += step;
      lastX = taxi.x;
      lastZ = taxi.z;
      // standing still with the meter running costs the rider waiting time
      if (taxi.speed < 1) waitingSeconds += dt;
      // the rider reacts to the driving: a slam, a long wait, the last corner
      const harshNow = taxi.harsh ?? 0;
      if (harshNow > lastHarsh) {
        lastHarsh = harshNow;
        message = 'براحة يا أسطى!';
        messageFor = 2.5;
        chatterIn = 12;
      } else if (toDest < 32 && !nearSaid) {
        nearSaid = true;
        message = 'على اليمين هنا يكفي';
        messageFor = 3;
      } else if (messageFor <= 0) {
        chatterIn -= dt;
        if (chatterIn <= 0) {
          chatterIn = 14 + Math.random() * 10;
          message = taxi.speed < 1 ? 'معلش، أنا مستعجل شوية' : CHATTER[Math.floor(Math.random() * CHATTER.length)];
          messageFor = 3;
        }
      }
      if (toDest < DROP_RADIUS && taxi.speed < STOP_SPEED) {
        const fare = Math.max(
          MIN_FARE,
          Math.round(MIN_FARE + (tripMetres / 1000) * FARE_PER_KM + (waitingSeconds / 60) * WAIT_PER_MIN),
        );
        const tip = Math.random() < 0.55 ? 1 + Math.floor(Math.random() * 3) : 0;
        money += fare + tip;
        trips += 1;
        save();
        state = 'done';
        // the trip card carries the summary, so no duplicate toast under it
        message = '';
        messageFor = 0;
        markerGroup.visible = false;
        // the rider rates the ride: standing about for too long costs stars
        const elapsed = Math.max(1, (performance.now() - tripStartMs) / 1000);
        const idleShare = waitingSeconds / elapsed;
        const harshEvents = Math.max(0, (taxi.harsh ?? 0) - harshAtStart);
        // a rider is a critic: standing about or slamming the brakes costs stars
        let rating = 5;
        if (idleShare > 0.25) rating -= 1;
        if (harshEvents >= 3) rating -= 1;
        if (harshEvents >= 6) rating -= 1;
        rating = Math.max(2, rating);
        cardId += 1;
        card = {
          id: cardId,
          fare,
          tip,
          metres: Math.round(tripMetres),
          rating,
          line:
            rating >= 5
              ? HAPPY_LINES[Math.floor(Math.random() * HAPPY_LINES.length)]
              : COOL_LINES[Math.floor(Math.random() * COOL_LINES.length)],
        };
        cardFor = 6;
      }
    } else if (messageFor <= 0) {
      state = 'waiting';
      markerGroup.visible = true;
      here = kerbPoint(city, taxi, 40, 110);
      destination = kerbPoint(city, taxi, 160, 340);
      passenger = createHero(0xd9e3ee, 0x37414c, 0xa9744f);
      group.add(passenger.root);
      place(here, PICKUP_COLOUR);
    }

    let prompt = '';
    if (messageFor > 0) prompt = message;
    else if (state === 'waiting' && toHere < 30) prompt = 'فيه راكب مستني — اقف جنبه';
    else if (state === 'onboard') prompt = 'خد الراكب للعلامة الخضرا';

    const running = Math.round(MIN_FARE + (tripMetres / 1000) * FARE_PER_KM + (waitingSeconds / 60) * WAIT_PER_MIN);
    const patience = state === 'onboard' ? Math.max(0, 1 - waitingSeconds / 90) : 1;
    return { prompt, money, state, trips, metres: Math.round(tripMetres), card, running, patience };
  };

  return {
    group,
    update,
    get money() {
      return money;
    },
    get trips() {
      return trips;
    },
    points() {
      return { state, here, destination };
    },
    passengerAt() {
      return state === 'boarding' ? { x: passenger.root.position.x, z: passenger.root.position.z } : null;
    },
    spend(amount: number) {
      if (amount <= 0) return true;
      if (money < amount) return false;
      money -= amount;
      save();
      return true;
    },
    /** dev only (?pose=board): stand a rider next to the cab so the boarding
     * cut can be photographed without driving a full pickup */
    debugPlaceAt(x: number, z: number) {
      here = { x, z, facing: Math.PI };
      place(here, PICKUP_COLOUR);
    },
    debugChatter(seconds: number) {
      chatterOverride = seconds;
      chatterIn = seconds;
    },
  };
}
