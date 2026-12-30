import RAPIER from '@dimforge/rapier3d-compat';
import { CLASSIC_TAXI } from '../src/physics/spec';
import { RaycastVehicle } from '../src/physics/vehicle';
const DT = 1/60;
await RAPIER.init();
const world = new RAPIER.World({x:0,y:-9.81,z:0});
world.timestep = DT;
world.createCollider(RAPIER.ColliderDesc.cuboid(600,0.5,600).setTranslation(0,-0.5,0).setFriction(1.0));
const car = new RaycastVehicle(world, CLASSIC_TAXI, {x:0,y:0.75,z:0});
const ctrl:any = (car as any).controller;
console.log('mass', car.body.mass());
let prev = 0;
for (let i=0;i<120;i++){
  car.update(DT, {throttle:1,brake:0,steer:0,handbrake:false});
  world.step();
  const v = car.body.linvel();
  if (i>20 && i%5===0) {
    console.log(i, 'vz', v.z.toFixed(3), 'dv', (v.z-prev).toFixed(4), 'fwdImpRL', ctrl.wheelForwardImpulse(2)?.toFixed(2), 'fwdImpFL', ctrl.wheelForwardImpulse(0)?.toFixed(2), 'susp', ctrl.wheelSuspensionForce(2)?.toFixed(0), 'rotRL', ctrl.wheelRotation(2)?.toFixed(1), 'eng', ctrl.wheelEngineForce(2)?.toFixed(0), 'normal', JSON.stringify(ctrl.wheelContactNormal(2)));
  }
  prev = v.z;
}
