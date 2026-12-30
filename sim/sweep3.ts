import RAPIER from '@dimforge/rapier3d-compat';
import { CLASSIC_TAXI, type VehicleSpec } from '../src/physics/spec';
import { RaycastVehicle } from '../src/physics/vehicle';
const DT = 1 / 60;
function makeWorld() {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = DT;
  world.createCollider(RAPIER.ColliderDesc.cuboid(4000, 0.5, 4000).setTranslation(0, -0.5, 0).setFriction(1.0));
  return world;
}
function accel(spec: VehicleSpec) {
  const world = makeWorld();
  const car = new RaycastVehicle(world, spec, { x: 0, y: 0.75, z: 0 });
  let t = 0, t100 = -1, top = 0;
  for (let i = 0; i < 60 * 80; i++) {
    car.update(DT, { throttle: 1, brake: 0, steer: 0, handbrake: false });
    world.step(); t += DT;
    if (t100 < 0 && car.speedKmh >= 100) t100 = t;
    top = Math.max(top, car.speedKmh);
  }
  return { t100, top };
}
function brake(spec: VehicleSpec, from = 80) {
  const world = makeWorld();
  const car = new RaycastVehicle(world, spec, { x: 0, y: 0.75, z: 0 });
  let t = 0;
  for (let i = 0; i < 40; i++) { car.update(DT, { throttle: 0, brake: 0, steer: 0, handbrake: false }); world.step(); }
  while (car.speedKmh < from && t < 80) { car.update(DT, { throttle: 1, brake: 0, steer: 0, handbrake: false }); world.step(); t += DT; }
  const z0 = car.body.translation().z;
  let guard = 0;
  while (car.speedKmh > 1 && guard < 3600) { car.update(DT, { throttle: 0, brake: 1, steer: 0, handbrake: false }); world.step(); guard++; }
  return car.body.translation().z - z0;
}
await RAPIER.init();
const rows: any[] = [];
for (const maxForce of [1600, 2000, 2400, 2800]) {
  for (const powerW of [60000, 64000, 68000]) {
    const spec: VehicleSpec = { ...CLASSIC_TAXI, engine: { ...CLASSIC_TAXI.engine, maxForce, powerW } };
    const r = accel(spec);
    rows.push({ maxForce, powerW, t100: +r.t100.toFixed(1), top: +r.top.toFixed(0) });
  }
}
console.table(rows);
const brakeRows: any[] = [];
for (const f of [130, 150, 170, 190, 210]) {
  const spec: VehicleSpec = { ...CLASSIC_TAXI, brakes: { ...CLASSIC_TAXI.brakes, maxForce: f } };
  brakeRows.push({ brakeForce: f, distance: +brake(spec).toFixed(1) });
}
console.table(brakeRows);
