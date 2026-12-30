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
function yaw(car: RaycastVehicle) { const r = car.body.rotation(); return Math.atan2(2*(r.w*r.y + r.x*r.z), 1-2*(r.y*r.y + r.x*r.x)); }
function test(spec: VehicleSpec, steer: number, targetKmh: number) {
  const world = makeWorld();
  const car = new RaycastVehicle(world, spec, { x: 0, y: 0.75, z: 0 });
  for (let i=0;i<40;i++){car.update(DT,{throttle:0,brake:0,steer:0,handbrake:false});world.step();}
  let t=0;
  while (car.speedKmh < targetKmh && t < 40) { car.update(DT,{throttle:1,brake:0,steer:0,handbrake:false}); world.step(); t+=DT; }
  let maxRoll=0, maxLat=0, maxPitch=0;
  let prevYaw = yaw(car);
  for (let i=0;i<180;i++){
    car.update(DT,{throttle:0.35,brake:0,steer,handbrake:false});
    world.step();
    const att = car.attitude;
    maxRoll = Math.max(maxRoll, Math.abs(att.roll));
    maxPitch = Math.max(maxPitch, Math.abs(att.pitch));
    const dy = yaw(car) - prevYaw; prevYaw = yaw(car);
    const v = car.body.linvel();
    const speed = Math.hypot(v.x, v.z);
    const lat = speed * (dy / DT);
    maxLat = Math.max(maxLat, Math.abs(lat));
  }
  return { maxRollDeg: +maxRoll.toFixed(2), maxLatG: +(maxLat/9.81).toFixed(2), maxPitchDeg: +maxPitch.toFixed(2), speedKmh: +car.speedKmh.toFixed(0), restY: +car.body.translation().y.toFixed(3) };
}
await RAPIER.init();
console.log('base', JSON.stringify(test(CLASSIC_TAXI, 0.5, 50)));
for (const k of [18, 14, 10]) {
  const spec: VehicleSpec = { ...CLASSIC_TAXI, wheel: { ...CLASSIC_TAXI.wheel, frontStiffness: k, rearStiffness: k*0.85 } };
  console.log('stiffness', k, JSON.stringify(test(spec, 0.5, 50)));
}
// braking pitch
const world = makeWorld();
const car = new RaycastVehicle(world, CLASSIC_TAXI, { x: 0, y: 0.75, z: 0 });
let t=0;
while (car.speedKmh < 60 && t<40) { car.update(DT,{throttle:1,brake:0,steer:0,handbrake:false}); world.step(); t+=DT; }
let maxPitch=0;
for (let i=0;i<120;i++){ car.update(DT,{throttle:0,brake:1,steer:0,handbrake:false}); world.step(); maxPitch=Math.max(maxPitch, Math.abs(car.attitude.pitch)); }
console.log('brake pitch deg', maxPitch.toFixed(2));
