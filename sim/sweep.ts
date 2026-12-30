import RAPIER from '@dimforge/rapier3d-compat';
import { CLASSIC_TAXI, type VehicleSpec } from '../src/physics/spec';
import { RaycastVehicle } from '../src/physics/vehicle';
const DT = 1 / 60;

function run(spec: VehicleSpec) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = DT;
  world.createCollider(RAPIER.ColliderDesc.cuboid(600, 0.5, 600).setTranslation(0, -0.5, 0).setFriction(1.0));
  const car = new RaycastVehicle(world, spec, { x: 0, y: 0.75, z: 0 });
  for (let i = 0; i < 40; i++) { car.update(DT, { throttle: 0, brake: 0, steer: 0, handbrake: false }); world.step(); }
  // accel
  let t = 0, t100 = -1, top = 0;
  const z0 = car.body.translation().z;
  while (t < 120) {
    car.update(DT, { throttle: 1, brake: 0, steer: 0, handbrake: false });
    world.step(); t += DT;
    top = Math.max(top, car.speedKmh);
    if (t100 < 0 && car.speedKmh >= 100) t100 = t;
    if (t100 > 0 && t > t100 + 40) break;
  }
  const dist = car.body.translation().z - z0;
  // braking from 80
  car.teleport({ x: 0, y: 0.75, z: 0 });
  for (let i = 0; i < 40; i++) { car.update(DT, { throttle: 0, brake: 0, steer: 0, handbrake: false }); world.step(); }
  t = 0;
  while (car.speedKmh < 80 && t < 60) { car.update(DT, { throttle: 1, brake: 0, steer: 0, handbrake: false }); world.step(); t += DT; }
  const z1 = car.body.translation().z;
  let guard = 0;
  while (car.speedKmh > 1 && guard < 3600) { car.update(DT, { throttle: 0, brake: 1, steer: 0, handbrake: false }); world.step(); guard++; }
  const brakeDist = car.body.translation().z - z1;
  return { t100, top, dist, brakeDist };
}

await RAPIER.init();
const results: any[] = [];
for (const maxForce of [2400, 2800, 3200, 3600]) {
  for (const powerW of [28000, 34000, 40000, 46000]) {
    const spec: VehicleSpec = { ...CLASSIC_TAXI, engine: { ...CLASSIC_TAXI.engine, maxForce, powerW } };
    const r = run(spec);
    results.push({ maxForce, powerW, t100: +r.t100.toFixed(1), top: +r.top.toFixed(0), brake: +r.brakeDist.toFixed(1) });
  }
}
console.table(results);
