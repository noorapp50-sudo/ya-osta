// Headless calibration: runs the shipping vehicle module in Node against a flat
// ground and measures the milestone-1 acceptance numbers.
import RAPIER from '@dimforge/rapier3d-compat';
import { CLASSIC_TAXI } from '../src/physics/spec';
import { RaycastVehicle } from '../src/physics/vehicle';

const DT = 1 / 60;

export function makeWorld() {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = DT;
  world.createCollider(RAPIER.ColliderDesc.cuboid(4000, 0.5, 4000).setTranslation(0, -0.5, 0).setFriction(1.0));
  return world;
}

function settle(world: RAPIER.World, car: RaycastVehicle, seconds: number) {
  for (let i = 0; i < seconds / DT; i++) {
    car.update(DT, { throttle: 0, brake: 0, steer: 0, handbrake: false });
    world.step();
  }
}

function accelTest(world: RAPIER.World, car: RaycastVehicle) {
  car.teleport({ x: 0, y: 0.75, z: 0 });
  settle(world, car, 0.5);
  let t = 0;
  let t100 = -1;
  let top = 0;
  const startZ = car.body.translation().z;
  while (t < 90) {
    car.update(DT, { throttle: 1, brake: 0, steer: 0, handbrake: false });
    world.step();
    t += DT;
    const kmh = car.speedKmh;
    top = Math.max(top, kmh);
    if (t100 < 0 && kmh >= 100) t100 = t;
    if (t > 60 && kmh < top - 1) break;
  }
  return { t100, top, distance: car.body.translation().z - startZ };
}

function brakeTest(world: RAPIER.World, car: RaycastVehicle, fromKmh: number) {
  car.teleport({ x: 0, y: 0.75, z: 0 });
  settle(world, car, 0.5);
  let t = 0;
  while (car.speedKmh < fromKmh && t < 60) {
    car.update(DT, { throttle: 1, brake: 0, steer: 0, handbrake: false });
    world.step();
    t += DT;
  }
  // let it settle at the target speed for a moment, then brake
  const startZ = car.body.translation().z;
  let d = 0;
  let guard = 0;
  while (car.speedKmh > 1 && guard < 60 / DT) {
    car.update(DT, { throttle: 0, brake: 1, steer: 0, handbrake: false });
    world.step();
    d = Math.abs(car.body.translation().z - startZ);
    guard++;
  }
  return { distance: d, fromKmh };
}

function rollTest(world: RAPIER.World, car: RaycastVehicle) {
  car.teleport({ x: 0, y: 0.75, z: 0 });
  settle(world, car, 0.5);
  let t = 0;
  let maxRoll = 0;
  while (t < 6) {
    car.update(DT, { throttle: 0.6, brake: 0, steer: 0.85, handbrake: false });
    world.step();
    t += DT;
    maxRoll = Math.max(maxRoll, Math.abs(car.attitude.roll));
  }
  return { maxRollDeg: maxRoll };
}

function handbrakeTest(world: RAPIER.World, car: RaycastVehicle) {
  car.teleport({ x: 0, y: 0.75, z: 0 });
  settle(world, car, 0.5);
  let t = 0;
  while (car.speedKmh < 60 && t < 30) {
    car.update(DT, { throttle: 1, brake: 0, steer: 0, handbrake: false });
    world.step();
    t += DT;
  }
  const heading0 = yawOf(car);
  t = 0;
  let maxYaw = 0;
  while (t < 3) {
    car.update(DT, { throttle: 0.3, brake: 0, steer: 0.7, handbrake: true });
    world.step();
    t += DT;
    let dy = yawOf(car) - heading0;
    while (dy > Math.PI) dy -= 2 * Math.PI;
    while (dy < -Math.PI) dy += 2 * Math.PI;
    maxYaw = Math.max(maxYaw, Math.abs((dy * 180) / Math.PI));
  }
  return { yawDeg: maxYaw, endSpeedKmh: car.speedKmh };
}

function yawOf(car: RaycastVehicle) {
  const r = car.body.rotation();
  return Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.x * r.x));
}

await RAPIER.init();
const world = makeWorld();
const car = new RaycastVehicle(world, CLASSIC_TAXI, { x: 0, y: 0.75, z: 0 });

const accel = accelTest(world, car);
const brake = brakeTest(world, car, 80);
const roll = rollTest(world, car);
const hand = handbrakeTest(world, car);
const restY = (() => {
  car.teleport({ x: 0, y: 0.75, z: 0 });
  settle(world, car, 2);
  return car.body.translation().y;
})();

console.log(JSON.stringify({ accel, brake, roll, hand, restY }, null, 2));
