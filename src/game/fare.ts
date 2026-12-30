// Milestone 5 start: one passenger, one trip, one fare. The passenger stands on
// the kerb under a marker; stop next to them and they get in, then drive to the
// drop-off marker to be paid.
import * as THREE from 'three';
import { createHero, type HeroVisual } from '../characters/hero';
import type { City } from '../world/city/generator';

export type FareState = 'waiting' | 'onboard' | 'done';

export interface FareUpdate {
  prompt: string;
  money: number;
  state: FareState;
  trips: number;
}

export interface FareSystem {
  group: THREE.Group;
  update(dt: number, taxi: { x: number; z: number; speed: number }): FareUpdate;
  readonly money: number;
}

const PICKUP_RADIUS = 8;
const DROP_RADIUS = 12;
const STOP_SPEED = 4;
const FARE_PER_METRE = 0.6;
const MIN_FARE = 8;

function kerbPoint(city: City, from: { x: number; z: number }, minDist: number, maxDist: number) {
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
    const off = road.width / 2 + 2.6;
    return { x: x + (-dz / len) * off * side, z: z + (dx / len) * off * side };
  }
  return { x: from.x + minDist, z: from.z };
}

export function createFareSystem(city: City, spawn: { x: number; z: number }): FareSystem {
  const group = new THREE.Group();

  const markerMat = new THREE.MeshStandardMaterial({
    color: 0xffcf4d,
    emissive: 0xffb300,
    emissiveIntensity: 0.9,
    roughness: 0.4,
  });
  const marker = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.0, 12), markerMat);
  marker.rotation.x = Math.PI;
  marker.castShadow = true;
  group.add(marker);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6),
    new THREE.MeshStandardMaterial({ color: 0xffcf4d, roughness: 0.5 }),
  );
  group.add(pole);

  let passenger: HeroVisual = createHero(0xd9e3ee, 0x37414c, 0xa9744f);
  group.add(passenger.root);

  let state: FareState = 'waiting';
  let money = 0;
  let trips = 0;
  let bob = 0;
  let tripStart = 0;
  let message = '';
  let messageFor = 0;
  let here = kerbPoint(city, spawn, 40, 90);
  let destination = kerbPoint(city, spawn, 180, 380);

  const place = (point: { x: number; z: number }) => {
    marker.position.set(point.x, 3.1, point.z);
    pole.position.set(point.x, 1.9, point.z);
    passenger.root.position.set(point.x, 0, point.z);
    passenger.setVisible(true);
  };
  place(here);

  const update = (dt: number, taxi: { x: number; z: number; speed: number }): FareUpdate => {
    bob += dt;
    marker.position.y = 3.1 + Math.sin(bob * 2.2) * 0.16;
    marker.rotation.y += dt * 1.4;
    passenger.update(dt, 0, 0);
    messageFor = Math.max(0, messageFor - dt);

    const toHere = Math.hypot(taxi.x - here.x, taxi.z - here.z);
    const toDest = Math.hypot(taxi.x - destination.x, taxi.z - destination.z);

    if (state === 'waiting') {
      if (toHere < PICKUP_RADIUS && taxi.speed < STOP_SPEED) {
        state = 'onboard';
        passenger.setVisible(false);
        marker.position.set(destination.x, 3.1, destination.z);
        pole.position.set(destination.x, 1.9, destination.z);
        tripStart = performance.now();
        message = 'الراكب ركب — روح للعلامة';
        messageFor = 4;
      }
    } else if (state === 'onboard') {
      if (toDest < DROP_RADIUS && taxi.speed < STOP_SPEED) {
        const metres = Math.max(60, ((performance.now() - tripStart) / 1000) * 12);
        const fare = Math.max(MIN_FARE, Math.round(metres * FARE_PER_METRE));
        money += fare;
        trips += 1;
        state = 'done';
        message = `وصلت — +${fare} جنيه`;
        messageFor = 5;
        marker.visible = false;
        pole.visible = false;
      }
    } else if (messageFor <= 0) {
      state = 'waiting';
      marker.visible = true;
      pole.visible = true;
      here = kerbPoint(city, taxi, 40, 110);
      destination = kerbPoint(city, taxi, 160, 340);
      passenger = createHero(0xd9e3ee, 0x37414c, 0xa9744f);
      group.add(passenger.root);
      place(here);
    }

    let prompt = '';
    if (messageFor > 0) prompt = message;
    else if (state === 'waiting' && toHere < 30) prompt = 'فيه راكب مستني — اقف جنبه';
    else if (state === 'onboard') prompt = 'خد الراكب للعلامة الصفرا';

    return { prompt, money, state, trips };
  };

  return {
    group,
    update,
    get money() {
      return money;
    },
  };
}
